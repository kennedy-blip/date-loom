"""Booking validation and availability, mirrored by bookingEngine.js."""
import re
from .wall_clock import DAY, MINUTE, stamp, iso, parse_wall, wall_to_instant, zone
from .slots import working_windows, subtract_intervals, union_intervals


def text(value, name, maximum, required=True):
    if not isinstance(value, str) or len(value) > maximum or required and not value.strip():
        raise ValueError('Invalid ' + name)
    return value.strip()


def integer(value, name, low, high):
    if type(value) is not int or not low <= value <= high:
        raise ValueError('Invalid ' + name)
    return value


def validate_page(data):
    if not isinstance(data, dict):
        raise ValueError('Invalid booking page')
    slug = text(data.get('slug'), 'page slug', 48)
    if not re.fullmatch(r'[a-z0-9][a-z0-9-]{2,47}', slug):
        raise ValueError('Use a 3–48 character lowercase slug')
    tz = text(data.get('timeZone'), 'timezone', 80)
    zone(tz)
    date_start, date_end = text(data.get('dateStart'), 'start date', 10), text(data.get('dateEnd'), 'end date', 10)
    parse_wall(date_start)
    parse_wall(date_end)
    if not 0 <= stamp(date_end) - stamp(date_start) <= 60 * DAY:
        raise ValueError('Booking date limits must span at most 60 days')
    if not isinstance(data.get('types'), list) or not 1 <= len(data['types']) <= 20:
        raise ValueError('Use 1–20 meeting types')
    types = []
    for kind in data['types']:
        identity = text(kind.get('id'), 'meeting type ID', 32)
        if not re.fullmatch(r'[a-z0-9-]+', identity):
            raise ValueError('Invalid meeting type ID')
        duration = integer(kind.get('duration'), 'duration', 5, 240)
        if duration % 5:
            raise ValueError('Use a duration in 5-minute steps')
        if kind.get('location') not in ('jitsi', 'text'):
            raise ValueError('Invalid meeting location')
        questions = kind.get('questions', [])
        if not isinstance(questions, list) or len(questions) > 5:
            raise ValueError('Use at most five custom questions')
        normalized = []
        for question in questions:
            qid = text(question.get('id'), 'question ID', 32)
            if not re.fullmatch(r'[a-z0-9-]+', qid) or type(question.get('required')) is not bool:
                raise ValueError('Invalid question')
            normalized.append({'id': qid, 'label': text(question.get('label'), 'question', 240), 'required': question['required']})
        if len({q['id'] for q in normalized}) != len(normalized):
            raise ValueError('Duplicate question IDs')
        types.append({'id': identity, 'name': text(kind.get('name'), 'meeting name', 100), 'duration': duration, 'location': kind['location'], 'locationText': text(kind.get('locationText', ''), 'location', 200, False), 'questions': normalized})
    if len({t['id'] for t in types}) != len(types):
        raise ValueError('Duplicate meeting type IDs')
    hours = {}
    for day in range(7):
        windows = data.get('weeklyHours', {}).get(str(day), data.get('weeklyHours', {}).get(day, []))
        if not isinstance(windows, list) or len(windows) > 3:
            raise ValueError('Use at most three working windows per day')
        hours[str(day)] = []
        for window in windows:
            def valid(value, end):
                return isinstance(value, str) and bool(re.fullmatch(r'\d{2}:\d{2}', value)) and int(value[3:]) < 60 and (int(value[:2]) < 24 or end and value == '24:00')
            if not isinstance(window, list) or len(window) != 2 or not valid(window[0], False) or not valid(window[1], True) or window[0] == window[1]:
                raise ValueError('Invalid working window')
            hours[str(day)].append(list(window))
    return {'slug': slug, 'title': text(data.get('title'), 'page title', 100), 'hostName': text(data.get('hostName'), 'host name', 60), 'timeZone': tz, 'dateStart': date_start, 'dateEnd': date_end, 'bufferBefore': integer(data.get('bufferBefore'), 'buffer before', 0, 120), 'bufferAfter': integer(data.get('bufferAfter'), 'buffer after', 0, 120), 'minNotice': integer(data.get('minNotice'), 'minimum notice', 0, 10080), 'weeklyHours': hours, 'types': types}


def booking_slots(page, typeId, date, now, busy=None, reserved=None):
    page = validate_page(page)
    kind = next((t for t in page['types'] if t['id'] == typeId), None)
    if not kind:
        raise ValueError('Unknown meeting type')
    parse_wall(date)
    if len(date) != 10:
        raise ValueError('Choose a calendar date')
    reference = stamp(now)
    if date < page['dateStart'] or date > page['dateEnd']:
        return []
    tomorrow = iso(stamp(date) + DAY)[:10]
    lower, upper = wall_to_instant(date + 'T00:00:00', page['timeZone']), wall_to_instant(tomorrow + 'T00:00:00', page['timeZone'])
    before, after = page['bufferBefore'] * MINUTE, page['bufferAfter'] * MINUTE
    blocked = [[a - after, b + before] for a, b in union_intervals((busy or []) + (reserved or []))]
    windows = [[a + before, b - after] for a, b in working_windows({'timeZone': page['timeZone'], 'workingHours': page['weeklyHours']}, lower, upper) if b - after > a + before]
    out = []
    import math
    for start, end in subtract_intervals(windows, blocked):
        candidate = math.ceil(max(start, reference + page['minNotice'] * MINUTE) / (15 * MINUTE)) * 15 * MINUTE
        while candidate + kind['duration'] * MINUTE <= end:
            out.append({'start': iso(candidate), 'end': iso(candidate + kind['duration'] * MINUTE)})
            if len(out) >= 100:
                return out
            candidate += 15 * MINUTE
    return out


def validate_guest(data, kind):
    name, email = text(data.get('name'), 'guest name', 100), text(data.get('email'), 'email', 254)
    if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]{2,}', email):
        raise ValueError('Enter a valid email address')
    request_id = text(data.get('requestId'), 'request ID', 80)
    if not re.fullmatch(r'[a-zA-Z0-9_-]{16,80}', request_id):
        raise ValueError('Invalid request ID')
    start = text(data.get('start'), 'start time', 30)
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z', start):
        raise ValueError('Choose a valid UTC slot')
    answers = {q['id']: text(data.get('answers', {}).get(q['id'], ''), 'answer', 2000, q['required']) for q in kind['questions']}
    return {'name': name, 'email': email, 'requestId': request_id, 'start': iso(stamp(start)), 'answers': answers}

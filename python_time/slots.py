"""Mirror of slotFinder.js: half-open interval operations and ranked candidates."""
import math
import re
from .wall_clock import stamp, iso, instant, wall_fields, wall_to_instant, wall_stamp, js_round, DAY, MINUTE


def union_intervals(intervals):
    ordered = []
    for interval in intervals:
        a, b = interval if isinstance(interval, list) else (interval['start'], interval['end'])
        start, end = stamp(a), stamp(b)
        if end <= start:
            raise ValueError('Interval end must follow start')
        ordered.append([start, end])
    ordered.sort()
    out = []
    for start, end in ordered:
        if out and start <= out[-1][1]:
            out[-1][1] = max(end, out[-1][1])
        else:
            out.append([start, end])
    return out


def subtract_intervals(windows, blocked):
    busy, free, cursor = union_intervals(blocked), [], 0
    for start, end in union_intervals(windows):
        offset = start
        while cursor < len(busy) and busy[cursor][1] <= offset:
            cursor += 1
        for a, b in busy[cursor:]:
            if a >= end:
                break
            if a > offset:
                free.append([offset, min(end, a)])
            offset = max(offset, b)
            if offset >= end:
                break
        if offset < end:
            free.append([offset, end])
    return free


def intersect_intervals(left, right):
    a, b, out, i, j = union_intervals(left), union_intervals(right), [], 0, 0
    while i < len(a) and j < len(b):
        start, end = max(a[i][0], b[j][0]), min(a[i][1], b[j][1])
        if start < end:
            out.append([start, end])
        if a[i][1] < b[j][1]:
            i += 1
        else:
            j += 1
    return out


def time_minutes(value):
    match = re.fullmatch(r'(\d{2}):(\d{2})', str(value))
    if not match or int(match[1]) > 24 or int(match[2]) > 59 or int(match[1]) == 24 and int(match[2]) != 0:
        raise ValueError('Working hours must use HH:mm')
    return int(match[1]) * 60 + int(match[2])


def from_minute(day, minutes, time_zone):
    date = instant(day + minutes // 1440 * DAY)
    return wall_to_instant([date.year, date.month, date.day, (minutes % 1440) // 60, minutes % 60, 0], time_zone)


def working_windows(attendee, range_start, range_end):
    lower, upper, tz = stamp(range_start), stamp(range_end), attendee.get('timeZone')
    if not tz:
        raise ValueError('Each attendee needs an IANA timezone')
    start, last = wall_fields(lower, tz), wall_fields(upper, tz)
    day, last_day = wall_stamp(start[:3] + [0, 0, 0]) - DAY, wall_stamp(last[:3] + [0, 0, 0])
    hours = attendee.get('workingHours')
    if hours is None:
        hours = {str(day): [['09:00', '17:00']] for day in range(1, 6)}
    windows = []
    while day <= last_day:
        weekday = (instant(day).weekday() + 1) % 7
        for rule in hours.get(str(weekday), hours.get(weekday, [])):
            if not isinstance(rule, list) or len(rule) != 2:
                raise ValueError('Working windows need a start and end')
            a, b = time_minutes(rule[0]), time_minutes(rule[1])
            if a == b:
                continue
            start, end = from_minute(day, a, tz), from_minute(day, b if b > a else b + 1440, tz)
            if end <= start:
                continue
            clipped = [max(lower, start), min(upper, end)]
            if clipped[1] > clipped[0]:
                windows.append(clipped)
        day += DAY
    return union_intervals(windows)


def score_candidate(start, end, attendees, prepared):
    energy = fairness = back_to_back = focus_adjacency = 0
    local = []
    for i, attendee in enumerate(attendees):
        fields, end_fields = wall_fields(start, attendee['timeZone']), wall_fields(end, attendee['timeZone'])
        hour = fields[3] + fields[4] / 60
        energy += max(0, min(1, 1 - max(0, abs(hour - 11) - 2) / 8))
        fairness += int(hour >= 8 and end_fields[3] + end_fields[4] / 60 < 19)
        def adjacent(intervals):
            return any(start >= b and start - b < 15 * MINUTE or end <= a and a - end < 15 * MINUTE for a, b in intervals)
        back_to_back += int(adjacent(prepared[i]['busy']))
        focus_adjacency += int(adjacent(prepared[i]['focus']))
        row = {key: attendee[key] for key in ('id', 'name') if key in attendee}
        row.update(timeZone=attendee['timeZone'], start=f'{fields[3]:02d}:{fields[4]:02d}', end=f'{end_fields[3]:02d}:{end_fields[4]:02d}')
        local.append(row)
    n = len(attendees)
    terms = {'workingHourFit': 3, 'energyFit': 2 * energy / n, 'fairness': 1.5 * fairness / n, 'backToBackPenalty': -2 * back_to_back / n, 'focusAdjacencyPenalty': -2.5 * focus_adjacency / n}
    reasons = sorted([['working-hour fit', terms['workingHourFit']], ['energy fit', terms['energyFit']], ['fairness', terms['fairness']]], key=lambda item: (-item[1], item[0]))
    names = ', '.join(str(a.get('name', '')) for a in attendees)
    fair_text = 'fair local times (08:00–19:00)' if fairness == n else 'some local times outside 08:00–19:00'
    explanation = f"{reasons[0][0]} + {reasons[1][0]}: inside {names}'s working hours; {fair_text}. Focus blocks avoided."
    explanation += ' Near an existing meeting.' if back_to_back else ' No back-to-back meetings.'
    if focus_adjacency:
        explanation += ' Near protected focus time.'
    return {'score': js_round(sum(terms.values())), 'terms': terms, 'explanation': explanation, 'local': local}


def find_slots(attendees, rangeStart, rangeEnd, duration=30, bufferBefore=0, bufferAfter=0, limit=8):
    lower, upper = stamp(rangeStart), stamp(rangeEnd)
    if not isinstance(attendees, list) or not 1 <= len(attendees) <= 50:
        raise ValueError('Choose between 1 and 50 attendees')
    if upper <= lower or upper - lower > 93 * DAY:
        raise ValueError('Choose a search range of at most 93 days')
    for name, value, maximum in [('duration', duration, 1440), ('buffer before', bufferBefore, 720), ('buffer after', bufferAfter, 720), ('limit', limit, 100)]:
        if type(value) is not int or not (1 if name in ('duration', 'limit') else 0) <= value <= maximum:
            raise ValueError('Invalid ' + name)
    prepared = []
    for attendee in attendees:
        busy, focus = union_intervals(attendee.get('busy') or []), union_intervals(attendee.get('focus') or [])
        blocked = [[a - bufferAfter * MINUTE, b + bufferBefore * MINUTE] for a, b in busy + focus]
        windows = [[a + bufferBefore * MINUTE, b - bufferAfter * MINUTE] for a, b in working_windows(attendee, lower, upper) if b - bufferAfter * MINUTE > a + bufferBefore * MINUTE]
        prepared.append({'busy': busy, 'focus': focus, 'free': subtract_intervals(windows, blocked)})
    common = prepared[0]['free']
    for attendee in prepared[1:]:
        common = intersect_intervals(common, attendee['free'])
        if not common:
            break
    candidates = []
    for lower, upper in common:
        start = math.ceil(lower / (5 * MINUTE)) * 5 * MINUTE
        while start + duration * MINUTE <= upper:
            end = start + duration * MINUTE
            candidates.append({'start': iso(start), 'end': iso(end), **score_candidate(start, end, attendees, prepared)})
            start += 5 * MINUTE
    candidates.sort(key=lambda slot: (-slot['score'], slot['start']))
    return candidates[:limit]

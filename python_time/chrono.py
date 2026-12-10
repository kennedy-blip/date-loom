"""Reference-anchored mirror of chronoParse.js. Never reads the system clock."""
import re
import unicodedata
from datetime import datetime, timedelta
from .wall_clock import stamp, wall_fields, wall_to_instant, iso

WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

def attendee_match(text):
    prefix = re.search(r'\bwith\s+', text, re.ASCII)
    if not prefix:
        return None
    begin = prefix.end()
    def letter(c):
        return unicodedata.category(c).startswith('L')
    def word(pos):
        if pos >= len(text) or not letter(text[pos]):
            return pos
        pos += 1
        while pos < len(text) and (letter(text[pos]) or text[pos] in "'-"):
            pos += 1
        return pos
    end = word(begin)
    if end == begin:
        return None
    space = re.match(r'\s+', text[end:])
    if space:
        second = end + space.end()
        if second < len(text) and unicodedata.category(text[second]) == 'Lu':
            end = word(second)
    return prefix.start(), end, text[begin:end]

def parse_event(text, now, timeZone='UTC'):
    if now is None:
        raise ValueError('A valid reference time is required')
    reference = stamp(now)
    current = wall_fields(reference, timeZone)
    fields, work, reminders, rule, minutes, has_day = list(current), str(text).strip(), [], '', 30, False
    attendee = attendee_match(work)
    video = bool(re.search(r'/video\b|\bcall\b', work, re.I | re.ASCII))
    work = re.sub(r'/video\b', '', work, flags=re.I | re.ASCII)
    reminder = re.search(r'\bremind\s+me\s+(\d+)\s*(hours?|h|minutes?|min|m)\s+before\b', work, re.I | re.ASCII)
    if reminder:
        reminders = [int(reminder[1]) * (60 if reminder[2].lower().startswith('h') else 1)]
        work = work.replace(reminder[0], '', 1)
    recurrence = re.search(r'\bevery\s+(?:(\d+)\s+)?(days?|weeks?|months?|years?)\b|\b(daily|weekly|monthly|yearly)\b|\bevery\s+((?:sun|mon|tue|wed|thu|fri|sat)\w*(?:\s*(?:,|and)\s*(?:sun|mon|tue|wed|thu|fri|sat)\w*)*)', work, re.I | re.ASCII)
    recurrence_days = []
    if recurrence:
        if recurrence[4]:
            recurrence_days = [WEEKDAYS.index(m.lower()) for m in re.findall(r'sun|mon|tue|wed|thu|fri|sat', recurrence[4], re.I)]
            rule = 'FREQ=WEEKLY;BYDAY=' + ','.join(CODES[n] for n in recurrence_days)
        else:
            name = (recurrence[2] or recurrence[3]).lower()
            frequency = 'DAILY' if name.startswith('da') else 'WEEKLY' if name.startswith('week') else 'MONTHLY' if name.startswith('month') else 'YEARLY'
            rule = 'FREQ=' + frequency
            if recurrence[1] and int(recurrence[1]) > 1:
                rule += ';INTERVAL=' + str(int(recurrence[1]))
        work = work.replace(recurrence[0], '', 1)
    duration = re.search(r'\b(?:for\s+)?(\d+)\s*h(?:ours?)?\s*(\d{1,2})\s*m?\b', work, re.I | re.ASCII)
    simple = re.search(r'\b(?:for\s+)?(\d+)\s*(hours?|h|minutes?|mins?|m)\b', work, re.I | re.ASCII)
    if duration:
        minutes = int(duration[1]) * 60 + int(duration[2])
        work = work.replace(duration[0], '', 1)
    elif simple:
        minutes = int(simple[1]) * (60 if simple[2].lower().startswith('h') else 1)
        work = work.replace(simple[0], '', 1)
    if not 1 <= minutes <= 10080:
        raise ValueError('Duration must be between 1 minute and 7 days')
    explicit = re.search(r'\b(\d{4})-(\d{2})-(\d{2})\b', work, re.ASCII)
    slash = re.search(r'\b(\d{1,2})/(\d{1,2})\b', work, re.ASCII)
    named = re.search(r'\b(Jan\w*|Feb\w*|Mar\w*|Apr\w*|May|Jun\w*|Jul\w*|Aug\w*|Sep\w*|Oct\w*|Nov\w*|Dec\w*)\s+(\d{1,2})(?:,?\s+(\d{4}))?\b', work, re.I | re.ASCII)
    inferred_year = False
    if explicit:
        fields[:3] = map(int, explicit.groups())
        work, has_day = work.replace(explicit[0], '', 1), True
    elif slash or named:
        fields[1] = int(slash[1]) if slash else MONTHS.index(named[1][:3].lower()) + 1
        fields[2] = int(slash[2] if slash else named[2])
        if named and named[3]:
            fields[0] = int(named[3])
        else:
            inferred_year = True
        work, has_day = work.replace((slash or named)[0], '', 1), True
    else:
        relative = re.search(r'\b(today|tomorrow|in\s+(\d+)\s+days?)\b', work, re.I | re.ASCII)
        weekday = re.search(r'\b(next\s+|this\s+)?(sun|mon|tue|wed|thu|fri|sat)\w*\b', work, re.I | re.ASCII)
        delta = 0
        if relative:
            delta = int(relative[2]) if relative[2] else 1 if relative[1].lower() == 'tomorrow' else 0
            has_day, work = True, work.replace(relative[0], '', 1)
        elif weekday:
            delta = (WEEKDAYS.index(weekday[2].lower()) - (datetime(*current).weekday() + 1) % 7) % 7
            if (weekday[1] or '').strip().lower() == 'next':
                delta += 7
            has_day, work = True, work.replace(weekday[0], '', 1)
        shifted = datetime(*fields[:3]) + timedelta(days=delta)
        fields[:3] = [shifted.year, shifted.month, shifted.day]
    time = re.search(r'\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b|\b(\d{1,2}):(\d{2})\b|\b(noon|midnight)\b', work, re.I | re.ASCII)
    hour, minute = 10, 0
    if time:
        if time[6]:
            hour = 12 if time[6].lower() == 'noon' else 0
        else:
            hour, minute = int(time[1] or time[4]), int(time[2] or time[5] or 0)
            if time[3]:
                if not 1 <= hour <= 12:
                    raise ValueError('Invalid 12-hour time')
                hour = hour % 12 + (12 if time[3].lower() == 'pm' else 0)
        work = work.replace(time[0], '', 1)
    fields[3:] = [hour, minute, 0]
    datetime(*fields)
    start = wall_to_instant(fields, timeZone)
    def shift_days(n):
        nonlocal fields, start
        date = datetime(*fields) + timedelta(days=n)
        fields = [date.year, date.month, date.day, hour, minute, 0]
        start = wall_to_instant(fields, timeZone)
    if recurrence_days:
        for _ in range(8):
            if (datetime(*fields).weekday() + 1) % 7 in recurrence_days and start > reference:
                break
            shift_days(1)
    elif inferred_year and start <= reference:
        fields[0] += 1
        start = wall_to_instant(fields, timeZone)
    elif not has_day and start <= reference:
        shift_days(1)
    title_attendee = attendee_match(work)
    if title_attendee:
        work = work[:title_attendee[0]] + work[title_attendee[1]:]
    title = re.sub(r'\s+', ' ', re.sub(r'\b(at|on)\b', '', work, flags=re.I | re.ASCII).strip(' \t\r\n,')).strip()
    result = {'title': title or 'Untitled event', 'start': iso(start), 'end': iso(start + minutes * 60000), 'timeZone': timeZone, 'rrule': rule, 'reminders': reminders, 'video': video, 'calendar': 'personal', 'load': 'medium', 'flexible': False}
    if attendee:
        result['attendee'] = attendee[2]
    return result

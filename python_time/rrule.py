"""Mirror of rruleEngine.js; original-day month-end clamp is intentional."""
import calendar
import math
import re
from datetime import datetime, timedelta
from .wall_clock import DAY, UTC, stamp, instant, iso, parse_wall, wall_fields, wall_to_instant

DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']

def parse_rule(value):
    pairs = re.sub(r'^RRULE:', '', str(value), flags=re.I).upper().split(';')
    rule = dict(pair.split('=', 1) for pair in pairs)
    allowed = {'FREQ', 'INTERVAL', 'COUNT', 'UNTIL', 'BYDAY', 'BYMONTHDAY', 'BYMONTH', 'BYSETPOS', 'WKST'}
    if set(rule) - allowed:
        raise ValueError('Unsupported recurrence property')
    if rule.get('FREQ') not in ('DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'):
        raise ValueError('Unsupported recurrence frequency')
    for key in ('INTERVAL', 'COUNT'):
        if rule.get(key) and (not re.fullmatch(r'\d+', rule[key]) or int(rule[key]) < 1):
            raise ValueError('Invalid ' + key)
    for key, low, high in [('BYMONTH', 1, 12), ('BYMONTHDAY', -31, 31), ('BYSETPOS', -366, 366)]:
        if any(not re.fullmatch(r'[-+]?\d+', n) or not low <= int(n) <= high or int(n) == 0 for n in split(rule.get(key))):
            raise ValueError('Invalid ' + key)
    if rule.get('WKST') and rule['WKST'] not in DAYS:
        raise ValueError('Invalid WKST')
    if any(not re.fullmatch(r'([+-]?[1-9]\d?)?(MO|TU|WE|TH|FR|SA|SU)', day) for day in split(rule.get('BYDAY'))):
        raise ValueError('Invalid BYDAY')
    if rule.get('UNTIL') and not re.fullmatch(r'\d{8}T\d{6}Z', rule['UNTIL']):
        raise ValueError('UNTIL must be a UTC timestamp')
    if rule.get('COUNT') and rule.get('UNTIL'):
        raise ValueError('Use COUNT or UNTIL, not both')
    if rule.get('UNTIL'):
        datetime.strptime(rule['UNTIL'], '%Y%m%dT%H%M%SZ')
    if rule['FREQ'] in ('DAILY', 'WEEKLY') and any(re.match(r'^[+-]?\d', day) for day in split(rule.get('BYDAY'))):
        raise ValueError('Ordinal BYDAY requires MONTHLY or YEARLY')
    return rule

def split(value):
    return value.split(',') if value else []

def weekday(date):
    return (date.weekday() + 1) % 7

def month_date(year, zero_month):
    year += zero_month // 12
    return datetime(year, zero_month % 12 + 1, 1, tzinfo=UTC)

def ordinal_match(date, token, yearly):
    match = re.fullmatch(r'([+-]?\d+)?([A-Z]{2})', token)
    ordinal = int(match[1] or 0)
    if weekday(date) != DAYS.index(match[2]):
        return False
    if not ordinal:
        return True
    first = datetime(date.year, 1 if yearly else date.month, 1, tzinfo=UTC)
    last = (datetime(date.year + 1, 1, 1, tzinfo=UTC) if yearly else month_date(date.year, date.month)) - timedelta(days=1)
    index = (date - first).days // 7 + 1
    reverse = -((last - date).days // 7 + 1)
    return index == ordinal if ordinal > 0 else reverse == ordinal

def expand_recurrence(start, rrule, timeZone='UTC', rangeStart=None, rangeEnd=None, limit=1000):
    rule = parse_rule(rrule)
    interval, count = int(rule.get('INTERVAL', 1)), int(rule['COUNT']) if rule.get('COUNT') else math.inf
    if type(limit) is not int or not 1 <= limit <= 100000:
        raise ValueError('Invalid expansion limit')
    fields = wall_fields(start, timeZone) if str(start).endswith('Z') else parse_wall(start)
    sy, sm, sd, hh, mm, ss = fields
    start_day = datetime(sy, sm, sd, tzinfo=UTC)
    start_instant = wall_to_instant(fields, timeZone)
    until = stamp(datetime.strptime(rule['UNTIL'], '%Y%m%dT%H%M%SZ').replace(tzinfo=UTC).isoformat()) if rule.get('UNTIL') else math.inf
    lower, upper = stamp(rangeStart) if rangeStart else -math.inf, stamp(rangeEnd) if rangeEnd else math.inf
    months = list(map(int, split(rule.get('BYMONTH'))))
    month_days = list(map(int, split(rule.get('BYMONTHDAY'))))
    by_day, positions = split(rule.get('BYDAY')), list(map(int, split(rule.get('BYSETPOS'))))
    wkst, seen, out = DAYS.index(rule.get('WKST', 'MO')), 0, []
    for period in range(20000):
        freq = rule['FREQ']
        if freq == 'DAILY':
            first = start_day + timedelta(days=period * interval)
            last = first + timedelta(days=1)
        elif freq == 'WEEKLY':
            first = start_day - timedelta(days=(weekday(start_day) - wkst) % 7) + timedelta(weeks=period * interval)
            last = first + timedelta(days=7)
        elif freq == 'MONTHLY':
            first, last = month_date(sy, sm - 1 + period * interval), month_date(sy, sm + period * interval)
        else:
            first, last = datetime(sy + period * interval, 1, 1, tzinfo=UTC), datetime(sy + period * interval + 1, 1, 1, tzinfo=UTC)
        if stamp(first.isoformat()) > min(upper, until) + 2 * DAY:
            break
        candidates, date = [], first
        while date < last:
            y, m, day = date.year, date.month, date.day
            length = calendar.monthrange(y, m)[1]
            eligible = not months or m in months
            eligible &= not month_days or any(day == (n if n > 0 else length + n + 1) for n in month_days)
            eligible &= not by_day or any(ordinal_match(date, token, freq == 'YEARLY' and not months) for token in by_day)
            if freq == 'WEEKLY' and not by_day and weekday(date) != weekday(start_day):
                eligible = False
            if freq in ('MONTHLY', 'YEARLY') and not by_day and not month_days and day != min(sd, length):
                eligible = False
            if freq == 'YEARLY' and not months and not by_day and not month_days and m != sm:
                eligible = False
            if eligible:
                candidates.append([y, m, day, hh, mm, ss])
            date += timedelta(days=1)
        if positions:
            indices = sorted({n - 1 if n > 0 else len(candidates) + n for n in positions})
            candidates = [candidates[i] for i in indices if 0 <= i < len(candidates)]
        for candidate in candidates:
            value = wall_to_instant(candidate, timeZone)
            if value < start_instant:
                continue
            if value > until:
                return out
            seen += 1
            if seen > count or value >= upper:
                return out
            if value >= lower:
                out.append(iso(value))
            if len(out) >= limit or seen >= count:
                return out
    return out

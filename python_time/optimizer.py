"""Seeded optimizer mirror. Input schedules are never mutated."""
import math
import re
from .wall_clock import stamp, iso, instant, wall_fields, wall_to_instant, wall_stamp, js_round, DAY, MINUTE


def guess_load(title=''):
    if re.search(r'deep|report|writ|research|code|design|strategy|analysis|explor', title, re.I):
        return 'high'
    if re.search(r'lunch|coffee|break|walk|admin|email|wrap|reflect', title, re.I):
        return 'low'
    return 'medium'


def energy_at(hour, chronotype=0, controlPoints=None):
    if not math.isfinite(hour) or not math.isfinite(chronotype) or abs(chronotype) > 2:
        raise ValueError('Invalid energy curve')
    if controlPoints is not None:
        if not isinstance(controlPoints, list) or len(controlPoints) != 4 or any(not math.isfinite(p['hour']) or not math.isfinite(p['value']) or not 0 <= p['value'] <= 1 or not 0 <= p['hour'] <= 24 for p in controlPoints):
            raise ValueError('Use four valid energy control points')
        points = sorted(controlPoints, key=lambda p: p['hour'])
        if len({p['hour'] for p in points}) != 4:
            raise ValueError('Control-point hours must be distinct')
        shifted = hour - chronotype
        if shifted <= points[0]['hour']:
            return points[0]['value']
        if shifted >= points[3]['hour']:
            return points[3]['value']
        for i in range(1, 4):
            if shifted <= points[i]['hour']:
                a, b = points[i - 1], points[i]
                return a['value'] + (b['value'] - a['value']) * (shifted - a['hour']) / (b['hour'] - a['hour'])
    def gaussian(x, mean, sigma):
        return math.exp(-.5 * ((x - mean) / sigma) ** 2)
    return min(1, max(0, gaussian(hour, 10 + chronotype, 2) + .7 * gaussian(hour, 18 + chronotype, 2.5) - .55 * gaussian(hour, 14, 1.2)))


def match_energy(energy, load):
    return energy + (.5 if energy >= .7 else 0) if load == 'high' else 1 - .5 * energy if load == 'low' else 1 - abs(energy - .55)


def numeric(events):
    result = []
    for event in events:
        start, end = stamp(event['start']), stamp(event['end'])
        if end <= start:
            raise ValueError('Event end must follow its start')
        result.append({**event, 'start': start, 'end': end, 'load': event.get('load') or guess_load(event.get('title', ''))})
    return result


def scorer(time_zone, curve):
    cache = {}
    def meta(start):
        if start not in cache:
            fields = wall_fields(start, time_zone)
            cache[start] = {'energy': energy_at(fields[3] + fields[4] / 60, **curve), 'day': fields[:3]}
        return cache[start]
    def score(schedule):
        ordered = sorted(schedule, key=lambda e: (e['start'], str(e['id']).encode('utf-16-be')))
        result = 0
        for i, event in enumerate(ordered):
            if event.get('calendar') != 'focus':
                result += match_energy(meta(event['start'])['energy'], event['load'])
            if i:
                previous = ordered[i - 1]
                gap = (event['start'] - previous['end']) / MINUTE
                if meta(previous['end'] - 1)['day'] == meta(event['start'])['day']:
                    if 0 <= gap < 15:
                        result -= .5
                    if 15 <= gap < 60:
                        result -= .75
            for other in ordered[:i]:
                if (event.get('calendar') == 'focus' or other.get('calendar') == 'focus') and event['start'] < other['end'] and event['end'] > other['start']:
                    result -= 3
        return result
    return score


def score_schedule(events, timeZone='UTC', chronotype=0, controlPoints=None):
    energy_at(10, chronotype, controlPoints)
    return scorer(timeZone, {'chronotype': chronotype, 'controlPoints': controlPoints})(numeric(events))


def optimize_schedule(events, rangeStart, rangeEnd, timeZone='UTC', chronotype=0, controlPoints=None, seed=55, iterations=2000, workStart=9, workEnd=17):
    if not isinstance(events, list) or len(events) > 500:
        raise ValueError('Use at most 500 events')
    if type(iterations) is not int or not 1 <= iterations <= 2000:
        raise ValueError('Use 1–2,000 iterations')
    if not math.isfinite(workStart) or not math.isfinite(workEnd) or workStart < 0 or workEnd > 24 or workEnd <= workStart:
        raise ValueError('Invalid optimizer working hours')
    energy_at(10, chronotype, controlPoints)
    lower, upper = stamp(rangeStart), stamp(rangeEnd)
    if upper <= lower or upper - lower > 32 * DAY:
        raise ValueError('Choose a range of up to 31 days')
    current = numeric(events)
    if len({e['id'] for e in current}) != len(current):
        raise ValueError('Event IDs must be unique')
    original = [dict(e) for e in current]
    movable = [i for i, e in enumerate(current) if e.get('flexible') and not e.get('pinned') and not e.get('rrule') and not e.get('seriesId') and e.get('calendar') != 'focus' and e['start'] >= lower and e['end'] <= upper]
    score = scorer(timeZone, {'chronotype': chronotype, 'controlPoints': controlPoints})
    before, state, instant_cache = score(current), int(seed) & 0xffffffff, {}
    def random():
        nonlocal state
        state = (state * 1664525 + 1013904223) & 0xffffffff
        return state / 4294967296
    def local_day(value):
        fields = wall_fields(value, timeZone)
        return wall_stamp(fields[:3] + [0, 0, 0])
    def local_instant(day, minute):
        key = day, minute
        if key not in instant_cache:
            date = instant(day)
            instant_cache[key] = wall_to_instant([date.year, date.month, date.day, minute // 60, minute % 60, 0], timeZone)
        return instant_cache[key]
    def conflict(index, target):
        return any(i != index and target['start'] < e['end'] and target['end'] > e['start'] for i, e in enumerate(current))
    domains = {}
    for i in movable:
        event = current[i]
        length, day, options = event['end'] - event['start'], local_day(event['start']), []
        for offset in (-1, 0, 1):
            date = day + offset * DAY
            if instant(date).weekday() in (5, 6):
                continue
            minute = math.ceil(workStart * 2) * 30
            while minute + length / MINUTE <= workEnd * 60:
                start = local_instant(date, minute)
                end = start + length
                if start >= lower and end <= upper:
                    options.append({'start': start, 'end': end, 'day': date})
                minute += 30
        domains[i] = options
    current_score = before
    for index in movable:
        placement, placement_score = current[index], current_score
        for target in domains[index]:
            if conflict(index, target):
                continue
            candidate = list(current)
            candidate[index] = {**current[index], 'start': target['start'], 'end': target['end']}
            next_score = score(candidate)
            if next_score > placement_score + 1e-9:
                placement, placement_score = candidate[index], next_score
        current[index], current_score = placement, placement_score
    best, best_score = [dict(e) for e in current], current_score
    for iteration in range(iterations if movable else 0):
        index = movable[math.floor(random() * len(movable))]
        event, domain = current[index], domains[index]
        if not domain:
            continue
        target = domain[math.floor(random() * len(domain))]
        distance = abs(target['start'] - event['start']) / MINUTE
        if distance < 30 or distance > 120 and abs(target['day'] - local_day(event['start'])) < DAY:
            continue
        if conflict(index, target):
            continue
        candidate = list(current)
        candidate[index] = {**event, 'start': target['start'], 'end': target['end']}
        next_score = score(candidate)
        delta = next_score - current_score
        temperature = math.pow(.05, iteration / max(1, iterations - 1))
        if delta > 0 or random() < math.exp(delta / temperature):
            current, current_score = candidate, next_score
            if next_score > best_score + 1e-9:
                best_score, best = next_score, [dict(e) for e in current]
    moves = []
    for index, event in enumerate(best):
        old = original[index]
        if event['start'] == old['start']:
            continue
        fields = wall_fields(event['start'], timeZone)
        local = f'{fields[3]:02d}:{fields[4]:02d}'
        moves.append({'id': event['id'], 'title': event.get('title', ''), 'from': iso(old['start']), 'fromEnd': iso(old['end']), 'to': iso(event['start']), 'end': iso(event['end']), 'reason': f"{event['load']} cognitive load at {local} local; improves the overall energy, adjacency and fragmentation score without overlapping another event.", 'load': event['load']})
    moves.sort(key=lambda move: (move['to'], str(move['id']).encode('utf-16-be')))
    return {'before': js_round(before), 'after': js_round(best_score), 'delta': js_round(best_score - before), 'moves': moves, 'iterations': iterations if movable else 0, 'timeZone': timeZone}

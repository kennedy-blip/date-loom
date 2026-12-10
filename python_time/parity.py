"""CLI and fixed-fixture runner shared by CI and the public read-only bench API."""
import json
from pathlib import Path
import sys
import time
from .rrule import expand_recurrence
from .chrono import parse_event
from .slots import find_slots
from .optimizer import optimize_schedule
from .booking import booking_slots
from .wall_clock import wall_to_instant, iso

FIXTURE_PATH = Path(__file__).parent / 'tests' / 'golden_vectors.json'

def fixtures():
    return json.loads(FIXTURE_PATH.read_text(encoding='utf-8'))

def evaluate(vector):
    engine, data = vector['engine'], vector['input']
    if engine == 'recurrence':
        return expand_recurrence(**data)
    if engine == 'parser':
        return parse_event(**data)
    if engine == 'slots':
        return find_slots(**data)
    if engine == 'booking':
        return booking_slots(**data)
    if engine == 'optimizer':
        return optimize_schedule(**data)
    if engine == 'timezone':
        return iso(wall_to_instant(data['local'], data.get('timeZone', 'UTC')))
    raise ValueError('Unknown engine')

def project(vector, actual):
    projection = vector.get('project')
    if isinstance(projection, list):
        return {key: actual[key] for key in projection}
    if projection == 'safeSlots':
        return bool(actual) and all(s['start'] >= '2025-01-07T15:00:00.000Z' and s['end'] <= '2025-01-07T16:00:00.000Z' for s in actual)
    if projection == 'firstStart':
        return actual[0]['start']
    if projection == 'energyMove':
        return {'to': actual['moves'][0]['to'], 'end': actual['moves'][0]['end'], 'delta': actual['delta']}
    return actual

def run_cases(cases):
    results = []
    for vector in cases:
        start = time.perf_counter()
        try:
            actual = evaluate(vector)
            row = {'id': vector['id'], 'engine': vector['engine'], 'input': vector['input'], 'actual': actual}
            if 'expected' in vector:
                row['goldenPassed'] = project(vector, actual) == vector['expected']
        except Exception as error:
            row = {'id': vector['id'], 'engine': vector['engine'], 'input': vector['input'], 'error': str(error)}
        row['milliseconds'] = (time.perf_counter() - start) * 1000
        results.append(row)
    return results

if __name__ == '__main__':
    if '--stdin' in sys.argv:
        cases = json.load(sys.stdin)
    else:
        cases = fixtures()['cases']
        if '--golden' in sys.argv:
            cases = [case for case in cases if case.get('golden')]
    print(json.dumps(run_cases(cases), ensure_ascii=False, allow_nan=False, separators=(',', ':')))

import unittest
from python_time.parity import fixtures, evaluate, project
from python_time.wall_clock import wall_to_instant, iso
from python_time.rrule import parse_rule
from python_time.chrono import parse_event
from python_time.slots import find_slots
from python_time.optimizer import optimize_schedule


class GoldenVectors(unittest.TestCase):
    def test_all_shared_cases_execute(self):
        for vector in fixtures()['cases']:
            with self.subTest(vector=vector['id']):
                result = evaluate(vector)
                if 'expected' in vector:
                    self.assertEqual(project(vector, result), vector['expected'])

    def test_invalid_recurrence(self):
        for rule in ['FREQ=HOURLY', 'FREQ=DAILY;INTERVAL=0', 'FREQ=MONTHLY;BYMONTH=13', 'FREQ=DAILY;BYDAY=XX', 'FREQ=DAILY;COUNT=2;UNTIL=20250101T000000Z']:
            with self.assertRaises(ValueError):
                parse_rule(rule)

    def test_reference_and_invalid_dates(self):
        with self.assertRaises(ValueError):
            parse_event('Lunch', None)
        with self.assertRaises(ValueError):
            parse_event('Dentist 2/30 9am', '2025-01-06T10:00:00Z')

    def test_gap_and_overlap(self):
        self.assertEqual(iso(wall_to_instant('2025-03-09T02:30:00', 'America/New_York')), '2025-03-09T07:00:00.000Z')
        self.assertEqual(iso(wall_to_instant('2025-11-02T01:30:00', 'America/New_York')), '2025-11-02T05:30:00.000Z')

    def test_no_unsafe_slot(self):
        vector = next(v for v in fixtures()['cases'] if v['id'] == 'slots-busy')
        self.assertTrue(project(vector, find_slots(**vector['input'])))

    def test_optimizer_does_not_mutate(self):
        import copy
        data = copy.deepcopy(next(v for v in fixtures()['cases'] if v['id'] == 'energy-golden')['input'])
        before = copy.deepcopy(data)
        result = optimize_schedule(**data)
        self.assertEqual(data, before)
        self.assertGreater(result['delta'], 0)


if __name__ == '__main__':
    unittest.main()

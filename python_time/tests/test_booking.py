import copy
import unittest
from python_time.parity import fixtures
from python_time.booking import validate_page, validate_guest, booking_slots


class BookingValidation(unittest.TestCase):
    def setUp(self):
        self.data = copy.deepcopy(next(v for v in fixtures()['cases'] if v['id'] == 'booking-basic')['input'])

    def test_invalid_page_settings(self):
        original = copy.deepcopy(self.data['page'])
        self.assertEqual(validate_page(original), original)
        for patch in [{'slug': '../secret'}, {'dateEnd': '2027-12-10'}, {'bufferBefore': -1}, {'minNotice': 1.5}, {'types': []}, {'weeklyHours': {'4': [['24:15', '25:00']]}}]:
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                validate_page({**original, **patch})
        self.assertEqual(self.data['page'], original)

    def test_guest_requirements(self):
        kind = {**self.data['page']['types'][0], 'questions': [{'id': 'topic', 'label': 'Topic?', 'required': True}]}
        guest = {'name': ' Guest ', 'email': 'guest@example.com', 'requestId': 'request_1234567890', 'start': '2026-12-10T09:00:00Z', 'answers': {'topic': 'Hello'}}
        self.assertEqual(validate_guest(guest, kind)['name'], 'Guest')
        for patch in [{'email': 'invalid'}, {'requestId': 'short'}, {'start': '2026-12-10T09:00:00'}, {'start': '2026-02-30T09:00:00Z'}, {'answers': {}}]:
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                validate_guest({**guest, **patch}, kind)

    def test_notice(self):
        self.data['page']['minNotice'] = 15
        self.data['now'] = '2026-12-10T09:01:00Z'
        self.assertEqual(booking_slots(**self.data)[0]['start'], '2026-12-10T09:30:00.000Z')

import json
import threading
import unittest
from http.client import HTTPConnection
from http.server import ThreadingHTTPServer
from api.dateloom import handler


class ParityAPI(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(('127.0.0.1', 0), handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def request(self, method, path):
        connection = HTTPConnection('127.0.0.1', self.server.server_port, timeout=10)
        connection.request(method, path)
        response = connection.getresponse()
        body, status, headers = json.loads(response.read()), response.status, dict(response.getheaders())
        connection.close()
        return status, headers, body

    def test_health_is_honest(self):
        status, _, body = self.request('GET', '/api/dateloom')
        self.assertEqual(status, 200)
        self.assertTrue(body['readOnly'])
        self.assertEqual(body['bookingApi'], 'not-implemented')
        self.assertEqual(body['syncApi'], 'not-connected')

    def test_parity_is_actual_python_results(self):
        status, headers, body = self.request('GET', '/api/dateloom?action=parity')
        self.assertEqual(status, 200)
        self.assertEqual(headers['Cache-Control'], 'no-store')
        self.assertEqual(body['runtime']['language'], 'Python')
        self.assertEqual(len(body['vectors']), 12)
        self.assertTrue(all(row.get('goldenPassed') for row in body['vectors']))
        self.assertEqual(next(row for row in body['vectors'] if row['id'] == 'energy-golden')['actual']['moves'][0]['to'], '2025-01-06T09:30:00.000Z')

    def test_unknown_and_write_endpoints_fail_closed(self):
        self.assertEqual(self.request('GET', '/missing')[0], 404)
        self.assertEqual(self.request('GET', '/api/dateloom?action=booking')[0], 400)
        self.assertEqual(self.request('POST', '/api/dateloom')[0], 501)

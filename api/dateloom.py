"""Vercel handler and standalone development server. No user calendars are sent.

Only fixed built-in fixtures execute over HTTP. CLI parity tests can exercise
additional vectors; this endpoint is not an arbitrary public compute service.
"""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, parse_qs
import argparse
import json
import sys
import time
from python_time.parity import fixtures, run_cases
from python_time.wall_clock import TZDATA_SOURCE, TZDATA_VERSION


def parity_payload():
    data = fixtures()
    start = time.perf_counter()
    vectors = run_cases([case for case in data['cases'] if case.get('golden')])
    return {'service': 'date-loom-python-parity', 'fixtureVersion': data['version'], 'runtime': {'language': 'Python', 'version': '.'.join(map(str, sys.version_info[:3])), 'tzdataSource': TZDATA_SOURCE, 'tzdataVersion': TZDATA_VERSION}, 'notes': data['notes'], 'vectors': vectors, 'milliseconds': (time.perf_counter() - start) * 1000}


class handler(BaseHTTPRequestHandler):
    server_version = 'DateLoom/55'

    def send_json(self, status, body):
        payload = json.dumps(body, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Length', str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path not in ('/', '/api/dateloom', '/api/dateloom.py'):
            self.send_json(404, {'error': 'Unknown endpoint'})
            return
        action = parse_qs(url.query).get('action', ['health'])[0]
        if action == 'health':
            self.send_json(200, {'service': 'date-loom-python-parity', 'status': 'available', 'readOnly': True, 'bookingApi': 'not-implemented', 'syncApi': 'not-connected'})
        elif action == 'parity':
            try:
                self.send_json(200, parity_payload())
            except Exception:
                self.send_json(500, {'error': 'Python parity could not complete. JavaScript calendar operation is unaffected.'})
        else:
            self.send_json(400, {'error': 'Supported actions: health, parity'})

    def do_POST(self):
        # No booking/sync receiver exists yet. Never report a fake successful write.
        self.send_json(501, {'error': 'Booking and sync writes are not implemented by this read-only service'})

    def log_message(self, format, *args):
        # Log only method/status, never query strings or request bodies.
        sys.stderr.write(f'Date Loom parity: {self.command} {args[1] if len(args) > 1 else ""}\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=8000)
    options = parser.parse_args()
    print(f'Date Loom Python parity listening on 0.0.0.0:{options.port}', flush=True)
    ThreadingHTTPServer(('0.0.0.0', options.port), handler).serve_forever()

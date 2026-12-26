#!/usr/bin/env python3
"""Local server for the simulator. Python standard library only.

    python3 server.py [--port 8765] [--open PAPER_ID]

Listens on this computer only. Finished and part-finished answers are saved in attempts/.
"""
import argparse, json, os, re, webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlsplit

ROOT = os.path.dirname(os.path.abspath(__file__))
PAPERS = os.path.join(ROOT, 'papers')
ATTEMPTS = os.path.join(ROOT, 'attempts')
APP = {'/', '/index.html', '/app.css', '/app.js'}
ID = re.compile(r'[A-Za-z0-9][A-Za-z0-9_-]{0,80}')
CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "
       "img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'")


def read(*parts):
    try:
        with open(os.path.join(*parts), encoding='utf-8') as f:
            return f.read()
    except OSError:
        return None


def folders(base):
    return sorted(d for d in (os.listdir(base) if os.path.isdir(base) else []) if ID.fullmatch(d))


def write(path, text):
    with open(path + '.tmp', 'w', encoding='utf-8') as f:
        f.write(text)
    os.replace(path + '.tmp', path)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=ROOT, **k)

    def local(self):
        """Only pages served by this server may talk to it."""
        port = self.server.server_port
        hosts = {f'localhost:{port}', f'127.0.0.1:{port}'}
        origin = self.headers.get('Origin')
        return self.headers.get('Host') in hosts and (not origin or urlsplit(origin).netloc in hosts)

    def reply(self, data, status=200):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('X-Content-Type-Options', 'nosniff')
        if not self.path.split('#')[0].split('?')[0].endswith('.pdf'):
            self.send_header('Content-Security-Policy', CSP)
        super().end_headers()

    def list_directory(self, path):
        self.send_error(404)

    def do_HEAD(self):
        self.do_GET()

    def do_GET(self):
        path = unquote(urlsplit(self.path).path)
        if not self.local():
            return self.send_error(403)
        if path == '/api/papers':
            out = []
            for d in folders(PAPERS):
                text = read(PAPERS, d, 'paper.json')
                try:
                    if text:
                        out.append(json.loads(text))
                except ValueError as e:
                    print(f'papers/{d}/paper.json is not valid JSON: {e}')
            return self.reply(out)
        if path == '/api/attempts':
            out = []
            for d in folders(ATTEMPTS):
                text = read(ATTEMPTS, d, 'attempt.json')
                if text:
                    out.append({**json.loads(text), 'feedback': read(ATTEMPTS, d, 'feedback.md')})
            return self.reply(out)
        if path in APP or (path.startswith('/papers/') and '..' not in path and '\\' not in path):
            return super().do_GET() if self.command == 'GET' else super().do_HEAD()
        self.send_error(404)

    def do_POST(self):
        size = int(self.headers.get('Content-Length') or 0)
        if not self.local() or self.headers.get('Content-Type') != 'application/json':
            return self.send_error(403)
        if self.path != '/api/attempts' or not 0 < size < 10_000_000:
            return self.send_error(400)
        try:
            data = json.loads(self.rfile.read(size))
            attempt, text = data['attempt'], data['text']
            if not ID.fullmatch(attempt['id']) or not isinstance(text, str):
                raise ValueError
        except (ValueError, KeyError, TypeError):
            return self.send_error(400)
        folder = os.path.join(ATTEMPTS, attempt['id'])
        os.makedirs(folder, exist_ok=True)
        write(os.path.join(folder, 'attempt.json'), json.dumps(attempt, indent=1, ensure_ascii=False))
        write(os.path.join(folder, 'answers.md'), text)
        self.reply({'saved': True})

    def log_message(self, *a):
        pass


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--port', type=int, default=8765)
    ap.add_argument('--open', metavar='PAPER_ID', nargs='?', const='', help='open the browser, optionally at one paper')
    args = ap.parse_args()
    url = f'http://localhost:{args.port}/'
    try:
        server = ThreadingHTTPServer(('127.0.0.1', args.port), Handler)
    except OSError as e:
        raise SystemExit(f'Port {args.port} is not free ({e}). If the simulator is already running, open {url}')
    if args.open is not None:
        webbrowser.open(url + (f'?paper={args.open}' if args.open else ''))
    print(f'OCS exam simulator: {url}   (Ctrl+C to stop)', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass

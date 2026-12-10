"""Run the Giltpip preview at http://127.0.0.1:8126/ with python preview.py."""

from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Lock
from urllib.parse import urlsplit
import mimetypes
import sys


ROOT = Path(__file__).resolve().parent
ENTRY = "index.html"
PREFIX = "/edition/"


class Editions:
    def __init__(self):
        self.lock = Lock()
        self.files = {}
        self.snapshots = {}

    def current(self):
        # Refresh only on document navigation. All the resources used by that
        # document keep their original bytes, even during edits in another tab.
        with self.lock:
            paths = [ROOT / ENTRY, *ROOT.glob("*.js"), *ROOT.glob("*.css")]
            paths.extend(path for path in (ROOT / "assets").rglob("*") if path.is_file())
            edition = sha256()
            snapshot = {}
            for path in sorted(paths):
                name = path.relative_to(ROOT).as_posix()
                stat = path.stat()
                stamp = (stat.st_mtime_ns, stat.st_size)
                cached = self.files.get(name)
                if cached is None or cached[0] != stamp:
                    data = path.read_bytes()
                    cached = (stamp, sha256(data).digest(), data)
                    self.files[name] = cached
                edition.update(name.encode() + b"\0" + cached[1])
                snapshot[name] = cached[2]
            revision = edition.hexdigest()[:20]
            self.snapshots.setdefault(revision, snapshot)
            return revision


editions = Editions()


class Preview(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def do_GET(self):
        self.respond(True)

    def do_HEAD(self):
        self.respond(False)

    def respond(self, include_body):
        url = urlsplit(self.path)
        path = url.path.lstrip("/")
        pinned = url.path.startswith(PREFIX)
        if pinned:
            revision, _, path = url.path[len(PREFIX):].partition("/")
        if path in ("", ENTRY):
            current = editions.current()
            if not pinned or revision != current:
                self.send_response(302)
                suffix = "?" + url.query if url.query else ""
                self.send_header("Location", PREFIX + current + "/" + suffix)
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            path = ENTRY
        elif not pinned:
            revision = editions.current()
        data = editions.snapshots.get(revision, {}).get(path)
        if data is None:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", mimetypes.guess_type(path)[0] or "application/octet-stream")
        immutable = pinned and path != ENTRY
        self.send_header("Cache-Control", "public, max-age=31536000, immutable" if immutable else "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        if include_body:
            try:
                self.wfile.write(data)
            except (ConnectionResetError, BrokenPipeError, ConnectionAbortedError):
                pass

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    editions.current()
    ThreadingHTTPServer.request_queue_size = 128
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8126
    ThreadingHTTPServer(("127.0.0.1", port), Preview).serve_forever()

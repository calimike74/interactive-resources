"""Serve the built site (out/) the way Vercel does: /eq-bench finds eq-bench.html. For looking at a test copy on this computer."""
import http.server, pathlib, sys
OUT = pathlib.Path(__file__).parents[2] / "out"
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a): super().__init__(*a, directory=str(OUT))
    def translate_path(self, p):
        q = pathlib.Path(super().translate_path(p))
        if not q.is_dir() and not q.exists() and q.with_name(q.name + ".html").exists(): return str(q.with_name(q.name + ".html"))
        return str(q)
    def send_head(self):      # a folder that is also a page (topic/): the page wins
        p = self.path.split("?")[0].rstrip("/"); f = OUT / (p.lstrip("/") + ".html")
        if p and f.exists(): self.path = p + ".html"
        return super().send_head()
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 3417), H).serve_forever()

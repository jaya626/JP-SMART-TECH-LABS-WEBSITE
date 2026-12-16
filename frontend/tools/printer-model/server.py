# Rebuilds frontend/public/models/fdm-printer.glb.
#   1. python frontend/tools/printer-model/server.py
#   2. open http://127.0.0.1:8765/export.html in Chrome or Edge
# The page builds the model and POSTs the GLB back; this server writes it
# to public/models/fdm-printer.glb. three.js comes from frontend/node_modules.
import http.server, os, urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
FRONTEND = os.path.normpath(os.path.join(HERE, "..", ".."))
THREE = os.path.join(FRONTEND, "node_modules", "three")
OUTPUTS = {
    "model.glb": os.path.join(FRONTEND, "public", "models", "fdm-printer.glb"),
    "info.json": os.path.join(HERE, "info.json"),
    "error.txt": os.path.join(HERE, "error.txt"),
}

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=HERE, **k)

    def translate_path(self, path):
        path = urllib.parse.urlparse(path).path
        if path.startswith("/three/build/"):
            return os.path.join(THREE, "build", path[len("/three/build/"):])
        if path.startswith("/three/jsm/"):
            return os.path.join(THREE, "examples", "jsm", path[len("/three/jsm/"):])
        return super().translate_path(path)

    def do_POST(self):
        name = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).get("name", [""])[0]
        target = OUTPUTS.get(name)
        if not target:
            self.send_response(400); self.end_headers(); return
        data = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        with open(target, "wb") as f:
            f.write(data)
        print("saved", target, len(data), "bytes")
        self.send_response(200); self.end_headers(); self.wfile.write(b"ok")

print("Open http://127.0.0.1:8765/export.html to rebuild the model")
http.server.ThreadingHTTPServer(("127.0.0.1", 8765), Handler).serve_forever()

#!/usr/bin/env python3
"""Serve the extracted EscapeWorld package locally and open the studio."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import webbrowser


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8080)
    parser.add_argument("--no-browser", action="store_true")
    options = parser.parse_args()
    root = Path(__file__).resolve().parent / "run"
    if not (root / "studio/index.html").is_file():
        parser.error("Extract the complete EscapeWorld ZIP before starting.")
    handler = partial(SimpleHTTPRequestHandler, directory=str(root))
    try:
        server = ThreadingHTTPServer(("127.0.0.1", options.port), handler)
    except OSError as error:
        parser.error(f"{error}. Try a different --port, or pass --port 0 for an available port.")
    with server:
        url = f"http://127.0.0.1:{server.server_port}/studio/"
        print(f"EscapeWorld: {url}\nLeave this window open. Press Ctrl+C to stop.", flush=True)
        if not options.no_browser:
            if not webbrowser.open(url):
                print("Open the printed URL in your browser.", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()

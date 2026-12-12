#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = []
# ///
"""
Serves one talk folder on 127.0.0.1 for the talk's whole life and collects answers one question at a time.

    serve.py TALK_DIR --title "<project> · <what we are doing>" [--timeout SECONDS] [--no-open]

The URL is the talk's root (its index.html opens the newest round), printed with the title and written to
TALK_DIR/served.url, which is removed again when the server ends. It stays the same for every round, so one tab
follows the whole talk. The title goes to TALK_DIR/talk.js, for the pages' tab title and top bar.

    GET  /version   {"page": n, "answers": n}: the newest mtime of the talk's files, and of its answers. The page
                    polls it and re-renders when `page` changes, refreshes its answers when `answers` does.
    POST /answer    one question's answer: {"round": "rounds/2/", "id": "BAR-1", "choice", "note", "notes", "pins",
                    "tweaks", "choices"}. Appended as one JSON line to TALK_DIR/answers.log, and merged into the
                    round's answers.json (for Claude) and answers.js (for the page, also when opened from disk):
                    `answers` holds the newest per question, `history` every one, oldest first.
    POST /pushed    Claude pushed something new: opens the URL with xdg-open, but only when no tab has polled
                    /version for TAB_GONE_AFTER seconds. Replies {"ok": true, "opened": bool}.
    POST /stop      ends the server, exit 0.

Exits 2 after TIMEOUT seconds (default 24 h) so a forgotten server always ends.
"""

import argparse
import datetime
import http.server
import json
import os
import pathlib
import socketserver
import subprocess
import sys
import threading
import time

ANSWER_FILES = {"answers.json", "answers.js", "answers.log", "served.url"}
FIELDS = ("choice", "note", "notes", "pins", "tweaks", "choices")
TAB_GONE_AFTER = 5.0
# A browser that was just started has not polled yet; a second push within this time must not open another tab.
OPEN_GRACE = 20.0


def newest_mtimes(talk: pathlib.Path) -> dict:
    page = answers = 0
    for root, dirs, files in os.walk(talk):
        dirs[:] = [d for d in dirs if not d.startswith(".")]
        for name in files:
            if name.startswith(".") or name.endswith(".tmp"):
                continue
            try:
                mtime = os.stat(os.path.join(root, name)).st_mtime_ns
            except FileNotFoundError:
                continue
            if name == "answers.js":
                answers = max(answers, mtime)
            elif name not in ANSWER_FILES:
                page = max(page, mtime)
    return {"page": page, "answers": answers}


def write_atomic(path: pathlib.Path, text: str) -> None:
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    tmp.replace(path)


def main() -> int:
    parser = argparse.ArgumentParser(description="Serve a browser-ask talk and collect its answers per question.")
    parser.add_argument("talk_dir", type=pathlib.Path)
    parser.add_argument("--title", required=True, help='names the talk among others: "<project> · <what we are doing>"')
    parser.add_argument("--timeout", type=float, default=86400, help="seconds until the server ends (default 24 h)")
    parser.add_argument("--no-open", action="store_true", help="never run xdg-open, on start or on a push")
    args = parser.parse_args()

    talk = args.talk_dir.resolve()
    if not (talk / "index.html").is_file():
        print(f"no index.html in {talk}: copy assets/index.html there", file=sys.stderr)
        return 1
    log = talk / "answers.log"
    log.touch()
    write_atomic(talk / "talk.js", f"window.ASK_TALK = {json.dumps({'title': args.title}, ensure_ascii=False)};\n")
    lock = threading.Lock()
    stop = threading.Event()
    url = ""
    last_poll = opened_at = float("-inf")

    def open_tab() -> None:
        nonlocal opened_at
        opened_at = time.monotonic()
        if not args.no_open:
            subprocess.Popen(["xdg-open", url], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                             start_new_session=True)

    def seen_tab() -> None:
        nonlocal last_poll
        last_poll = time.monotonic()

    def open_unless_shown() -> bool:
        with lock:
            now = time.monotonic()
            if now - last_poll < TAB_GONE_AFTER or now - opened_at < OPEN_GRACE:
                return False
            open_tab()
            return True

    def record(event: dict) -> dict:
        round_dir = (talk / str(event.get("round", ""))).resolve()
        if not round_dir.is_relative_to(talk) or not (round_dir / "index.html").is_file():
            raise ValueError("unknown round")
        if not isinstance(event.get("id"), str) or not event["id"]:
            raise ValueError("no id")
        round_path = round_dir.relative_to(talk).as_posix() + "/"
        entry = {k: event[k] for k in FIELDS if event.get(k) not in (None, "", [], {})}
        entry["at"] = datetime.datetime.now().astimezone().isoformat(timespec="seconds")
        with lock:
            state_file = round_dir / "answers.json"
            state = json.loads(state_file.read_text(encoding="utf-8")) if state_file.is_file() else {}
            state["round"] = round_path
            if event.get("title"):
                state["title"] = event["title"]
            state.setdefault("answers", {})[event["id"]] = entry
            state.setdefault("history", {}).setdefault(event["id"], []).append(entry)
            text = json.dumps(state, indent=2, ensure_ascii=False)
            write_atomic(state_file, text + "\n")
            write_atomic(round_dir / "answers.js", f"window.ASK_ANSWERS = {text};\n")
            with log.open("a", encoding="utf-8") as out:
                out.write(json.dumps({"round": round_path, "id": event["id"], **entry}, ensure_ascii=False) + "\n")
        return state

    class Handler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **kw):
            super().__init__(*a, directory=str(talk), **kw)

        def reply(self, status: int, body: dict) -> None:
            data = json.dumps(body, ensure_ascii=False).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self):
            if self.path.split("?")[0] == "/version":
                seen_tab()
                self.reply(200, newest_mtimes(talk))
            else:
                super().do_GET()

        def do_POST(self):
            if self.path == "/stop":
                self.reply(200, {"ok": True})
                stop.set()
                return
            if self.path == "/pushed":
                self.reply(200, {"ok": True, "opened": open_unless_shown()})
                return
            if self.path != "/answer":
                self.send_error(404)
                return
            try:
                event = json.loads(self.rfile.read(int(self.headers.get("Content-Length", "0"))))
                state = record(event)
            except (json.JSONDecodeError, ValueError, AttributeError, TypeError) as error:
                self.reply(400, {"ok": False, "error": str(error)})
                return
            self.reply(200, {"ok": True, "state": state})

        def end_headers(self):
            # Every poll and every re-injected script must see the file as it is now.
            self.send_header("Cache-Control", "no-store")
            super().end_headers()

        def log_message(self, *_):
            pass

    with socketserver.ThreadingTCPServer(("127.0.0.1", 0), Handler) as server:
        server.daemon_threads = True
        url = f"http://127.0.0.1:{server.server_address[1]}/"
        (talk / "served.url").write_text(url + "\n", encoding="utf-8")
        threading.Thread(target=server.serve_forever, daemon=True).start()
        print(f"{args.title}: {url}", flush=True)
        open_tab()
        try:
            stopped = stop.wait(args.timeout)
        finally:
            server.shutdown()
            (talk / "served.url").unlink(missing_ok=True)

    if stopped:
        print("stopped", flush=True)
        return 0
    print(f"timed out after {args.timeout:.0f} s", flush=True)
    return 2


if __name__ == "__main__":
    sys.exit(main())

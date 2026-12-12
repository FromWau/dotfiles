#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = []
# ///
"""
Cuts code snippets out of files for a browser-ask page, so a page shows the code at a place, not a line number.

    snippets.py ROOT PLACE [PLACE ...]

ROOT is the repository the places are relative to. A PLACE is `path/to/File.kt:42` or `path/to/File.kt:42-48`;
a bare file name (`Answering.kt:42`) is looked up under ROOT and must match one file. A single line is widened to
a few lines around it (--around, default 2), so the snippet reads as code; a range is taken as given, at most
--max lines. Prints a JSON array of {file, line, code}, the form render.js's `snippets` takes; a place that cannot be
resolved prints {file, line, error} instead, so nothing is dropped silently.
"""

import argparse
import json
import pathlib
import re
import sys


def main() -> int:
    parser = argparse.ArgumentParser(description="Cut code snippets for a browser-ask page.")
    parser.add_argument("root", type=pathlib.Path)
    parser.add_argument("places", nargs="+")
    parser.add_argument("--around", type=int, default=2, help="lines of context around a single line")
    parser.add_argument("--max", type=int, default=14, help="most lines in one snippet")
    args = parser.parse_args()
    root = args.root.resolve()
    out = []
    for place in args.places:
        match = re.fullmatch(r"(.+?):(\d+)(?:-(\d+))?", place.strip())
        if not match:
            out.append({"file": place, "line": None, "error": "not file:line or file:from-to"})
            continue
        name, start, end = match.group(1), int(match.group(2)), match.group(3)
        path = root / name
        if not path.is_file():
            hits = [p for p in root.rglob(pathlib.Path(name).name)
                    if "/build/" not in str(p) and "/.claude/" not in str(p) and str(p).endswith(name)]
            if len(hits) != 1:
                out.append({"file": name, "line": start, "error": f"{len(hits)} files match"})
                continue
            path = hits[0]
        lines = path.read_text(encoding="utf-8", errors="replace").split("\n")
        if end is None:
            first, last = max(1, start - args.around), min(len(lines), start + args.around)
        else:
            first, last = start, min(int(end), start + args.max - 1, len(lines))
        code = "\n".join(lines[first - 1:last])
        # drop the common indentation, so a snippet from deep in a file starts at the left edge
        indent = min((len(l) - len(l.lstrip()) for l in code.split("\n") if l.strip()), default=0)
        code = "\n".join(l[indent:] for l in code.split("\n"))
        out.append({"file": str(path.relative_to(root)), "line": first, "code": code})
    json.dump(out, sys.stdout, ensure_ascii=False, indent=1)
    print()
    return 0


if __name__ == "__main__":
    sys.exit(main())

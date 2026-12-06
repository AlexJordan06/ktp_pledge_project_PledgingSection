#!/usr/bin/env python3
"""
DEMO-ONLY changes for the test site (GitHub Pages at alexjordan06.github.io/<repo>/).

This script is applied ONLY on the `preview` branch. The `pledging-section`
branch (the one that gets merged into the real ktpvandy.org repo) never
contains these changes, so nothing here has to be undone after approval.

What it does:
  1. Removes CNAME so the demo doesn't try to claim ktpvandy.org.
  2. Adds .nojekyll so GitHub Pages serves the files as-is.
  3. Turns site-root links ("/about") into folder-relative links ("./about"),
     because the demo lives in a sub-folder, not at the root of a domain.
  4. Points the old /ktp-in-action redirect at the demo's Brotherhood page.
  5. Asks search engines not to index the demo (so it never competes with
     the real ktpvandy.org in Google).
Run from the repo root:  python3 demo/make_demo.py
"""
import glob, os, re

if os.path.exists("CNAME"):
    os.remove("CNAME")
open(".nojekyll", "w").close()

changed = []
for f in sorted(glob.glob("*.html") + glob.glob("js/*.js")):
    s = open(f, encoding="utf-8", newline="").read(); o = s   # newline="" keeps each file's original line endings
    s = re.sub(r'(href|src)="/(?!/)', r'\1="./', s)                       # href="/about" -> href="./about"
    s = re.sub(r'(http-equiv="refresh" content="\d+;\s*url=)/', r'\1./', s)  # meta refresh to /brotherhood
    if f.endswith(".js") and "supabase.co" not in s:                         # files that call Supabase at "/rest/v1/..." are left alone
        s = re.sub(r"'/(?=[a-z])", "'./", s)                                 # NAV entries '/about' -> './about'
    if f.endswith(".html") and 'name="robots"' not in s:
        s = s.replace("<head>", '<head>\n  <meta name="robots" content="noindex, nofollow"> <!-- demo copy -->', 1)
    if s != o:
        open(f, "w", encoding="utf-8", newline="").write(s); changed.append(f)
print("demo changes applied to", len(changed), "files")

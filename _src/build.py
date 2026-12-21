#!/usr/bin/env python3
"""
CLQ Technologies site builder.

  python3 _src/build.py

Reads _src/pages/*.html, wraps each in _src/partials/layout.html, swaps in
tokens, and writes the finished pages to the repo root (what GitHub Pages
serves). Folders starting with "_" are not published by GitHub Pages.

Tokens
  {{key}}            a value from site.config.json (phone_display, email, ...)
  {{> name}}         the contents of _src/partials/name.html
  {{i:icon-name}}    an inline Tabler icon from _src/icons/icon-name.svg
  {{active:name}}    aria-current="page" when the page's nav value matches
  {{page.key}}       a value from the page's front matter
  {{year}}           the current year

Front matter (top of each page, between --- lines)
  out:         output filename, e.g. index.html
  title:       <title>
  description: meta description
  nav:         which nav item to mark current (home, services, diagnostic, area, check)
  noindex:     yes  -> robots noindex and left out of the sitemap
  priority:    sitemap priority (default 0.7)
  layout:      partial to wrap the page in (default layout)

Optional blocks inside a page
  <!--HEAD--> ... <!--/HEAD-->        extra tags for <head>
  <!--SCRIPTS--> ... <!--/SCRIPTS-->  extra scripts before </body>
"""
import datetime
import json
import os
import re
import sys

SRC = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(SRC)
TABLER_DIR = os.environ.get("TABLER_DIR")  # optional: package/icons folder to copy new icons from

cfg = json.load(open(os.path.join(SRC, "site.config.json")))
cfg = {k: v for k, v in cfg.items() if not k.startswith("_")}
cfg["year"] = str(datetime.date.today().year)
import hashlib
_h = hashlib.sha1()
for _f in ("assets/css/site.css", "assets/js/site.js", "assets/js/flow.js"):
    _p = os.path.join(ROOT, _f)
    if os.path.exists(_p):
        _h.update(open(_p, "rb").read())
cfg["v"] = _h.hexdigest()[:8]  # cache-buster for css/js links
cfg["client_config"] = json.dumps({
    "leadEndpoint": cfg["lead_endpoint"],
    "bookingUrl": cfg["booking_url"],
    "email": cfg["email"],
    "phoneDisplay": cfg["phone_display"],
    "phoneTel": cfg["phone_tel"],
})
cfg["booking_or_phone_cta"] = (
    f'<a href="{cfg["booking_url"]}" class="btn btn-primary btn-lg" data-track="book_click">Pick a time on the calendar</a>'
    if cfg["booking_url"] else
    f'<a href="tel:{cfg["phone_tel"]}" class="btn btn-primary btn-lg" data-track="call_click">Call {cfg["phone_display"]}</a>'
)

errors = []


def partial(name):
    p = os.path.join(SRC, "partials", name + ".html")
    if not os.path.exists(p):
        errors.append(f"missing partial: {name}")
        return ""
    return open(p).read()


def icon(name):
    p = os.path.join(SRC, "icons", name + ".svg")
    if not os.path.exists(p) and TABLER_DIR:
        t = os.path.join(TABLER_DIR, name + ".svg")
        if os.path.exists(t):
            os.makedirs(os.path.dirname(p), exist_ok=True)
            open(p, "w").write(open(t).read())
    if not os.path.exists(p):
        errors.append(f"missing icon: {name}")
        return ""
    svg = open(p).read()
    inner = re.search(r"<svg[^>]*>(.*)</svg>", svg, re.S).group(1)
    inner = re.sub(r'<path stroke="none" d="M0 0h24v24H0z" fill="none"\s*/>', "", inner)
    inner = re.sub(r"\s+", " ", inner).strip()
    filled = name.endswith("-filled")
    attrs = 'fill="currentColor" stroke="none"' if filled else \
        'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"'
    return f'<svg class="i" viewBox="0 0 24 24" {attrs} aria-hidden="true">{inner}</svg>'


def parse(path):
    raw = open(path).read()
    m = re.match(r"---\n(.*?)\n---\n", raw, re.S)
    meta = {}
    if m:
        for line in m.group(1).splitlines():
            if ":" in line:
                k, v = line.split(":", 1)
                meta[k.strip()] = v.strip()
        raw = raw[m.end():]
    head = re.search(r"<!--HEAD-->(.*?)<!--/HEAD-->", raw, re.S)
    scripts = re.search(r"<!--SCRIPTS-->(.*?)<!--/SCRIPTS-->", raw, re.S)
    body = re.sub(r"<!--HEAD-->.*?<!--/HEAD-->|<!--SCRIPTS-->.*?<!--/SCRIPTS-->", "", raw, flags=re.S)
    return meta, body, head.group(1) if head else "", scripts.group(1) if scripts else ""


def render(text, meta, depth=0):
    if depth > 5:
        return text
    text = re.sub(r"\{\{>\s*([\w-]+)\s*\}\}", lambda m: render(partial(m.group(1)), meta, depth + 1), text)
    text = re.sub(r"\{\{i:([\w-]+)\}\}", lambda m: icon(m.group(1)), text)
    text = re.sub(r"\{\{active:([\w-]+)\}\}",
                  lambda m: ' aria-current="page"' if meta.get("nav") == m.group(1) else "", text)
    text = re.sub(r"\{\{page\.([\w-]+)\}\}", lambda m: meta.get(m.group(1), ""), text)

    def val(m):
        k = m.group(1)
        if k in cfg:
            return str(cfg[k])
        errors.append(f"unknown token {{{{{k}}}}} in {meta.get('out')}")
        return m.group(0)
    return re.sub(r"\{\{([\w-]+)\}\}", val, text)


pages = []
for f in sorted(os.listdir(os.path.join(SRC, "pages"))):
    if not f.endswith(".html"):
        continue
    meta, body, head, scripts = parse(os.path.join(SRC, "pages", f))
    meta.setdefault("out", f)
    meta["robots"] = "noindex, follow" if meta.get("noindex") == "yes" else "index, follow"
    meta["canonical"] = cfg["base_url"] + "/" + ("" if meta["out"] == "index.html" else meta["out"])
    layout = partial(meta.get("layout", "layout"))
    html = layout.replace("<!--CONTENT-->", body).replace("<!--HEAD_EXTRA-->", head).replace("<!--SCRIPTS_EXTRA-->", scripts)
    html = render(html, meta)
    leftover = re.findall(r"\{\{[^}]*\}\}", html)
    if leftover:
        errors.append(f"{meta['out']}: unresolved {sorted(set(leftover))}")
    open(os.path.join(ROOT, meta["out"]), "w").write(html)
    pages.append(meta)
    print(f"  built {meta['out']:28} {len(html)//1024:>4} KB")

today = datetime.date.today().isoformat()
urls = "\n".join(
    f"  <url><loc>{p['canonical']}</loc><lastmod>{today}</lastmod><priority>{p.get('priority', '0.7')}</priority></url>"
    for p in pages if p.get("noindex") != "yes")
open(os.path.join(ROOT, "sitemap.xml"), "w").write(
    f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{urls}\n</urlset>\n')

if errors:
    print("\nPROBLEMS:")
    for e in sorted(set(errors)):
        print("  -", e)
    sys.exit(1)
print("done.")

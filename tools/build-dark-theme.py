#!/usr/bin/env python3
"""Build the dark theme for every WorkWebTools page.

The light theme is the source of truth. This script reads each page's <style>
blocks, and for every rule that sets a colour it writes the same rule again,
scoped to :root[data-theme="dark"], with the colour swapped for its dark
counterpart. The result goes into a <style id="wwt-dark"> block at the end of
each page's <head> (and into assets/theme.css), replacing the previous one.

Run it again after changing any page's colours:

    python3 tools/build-dark-theme.py

Colours in the palette below map by hand. Any other colour keeps its hue and
has its lightness flipped. Rules for the AP / ADI report preview (.sheet) are
left alone, so the report stays black on white like the pasted document.
"""
import colorsys
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES = ['index.html', 'search-string-generator/index.html',
         'ap-adi-summary-builder/index.html', 'tlo-cleaner/index.html']
SCOPE = ':root[data-theme="dark"]'

# Surfaces, lines and fills (background, border, shadow, and most variables).
FILL = {
    'E5DFD8': '161D24',  # canvas
    'D7D0C7': '10161C',  # desk / preview area
    'FFFFFF': '1E2731', 'FBFAF8': '1E2731',  # cards, fields
    'F2EEE9': '28323C', 'F4F1EC': '28323C', 'EEE9E3': '242E38', 'FAF8F5': '222B35', 'E9E3DC': '2A343E',
    'A0A09D': '5A6672',  # outlines
    'CEC7BE': '313C47', 'C7BFB5': '36414C', 'D0C9C0': '313C47', 'DCD6CE': '2A343E', 'DAD3CA': '2C3640',
    '334B62': '3D5A76', '24384B': '4A6B8A',  # buttons, dark panels, their hover
    'E2CEA5': '5E5136',  # wheat accent as a fill
    '15191E': 'ECE7E1', '3E444A': 'B4B9BE',  # ink used as a border
    '698BA8': '8FB0CC',  # focus
    'B3261E': 'E0675C',  # gaps / errors
}
# Text colours (color, caret-color, text-stroke).
TEXT = {
    '15191E': 'ECE7E1', '334B62': 'ECE7E1',
    '3E444A': 'B4B9BE', '5A6168': 'B4B9BE',
    '6E747A': '9BA2A8', '8A8F94': '8C949B', 'A0A09D': '7E8790',
    'FFFFFF': 'FFFFFF', 'E2CEA5': 'E2CEA5',
    'B3261E': 'F08A80', '698BA8': '9DB7CE',
}
TEXT_PROPS = {'color', 'caret-color', '-webkit-text-stroke', '-webkit-text-fill-color', 'text-decoration-color'}

COLOR = re.compile(r'#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\b(?:white|black)\b')


def parse_color(tok):
    t = tok.lower()
    if t == 'white': return (255, 255, 255, None)
    if t == 'black': return (0, 0, 0, None)
    if t.startswith('#'):
        h = t[1:]
        if len(h) in (3, 4): h = ''.join(c * 2 for c in h)
        a = h[6:8] or None
        return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)
    nums = [n.strip() for n in t[t.index('(') + 1:-1].split(',')]
    return (int(float(nums[0])), int(float(nums[1])), int(float(nums[2])), nums[3] if len(nums) > 3 else None)


def flip(r, g, b):
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    l = min(.93, max(.08, 1 - l))
    r, g, b = colorsys.hls_to_rgb(h, l, s * .85)
    return '%02X%02X%02X' % (round(r * 255), round(g * 255), round(b * 255))


def map_color(tok, role):
    r, g, b, a = parse_color(tok)
    if (r, g, b) == (0, 0, 0) and a is not None:  # shadows and scrims stay
        return tok
    key = '%02X%02X%02X' % (r, g, b)
    if key == '000000':
        key = '15191E'
    table = TEXT if role == 'text' else FILL
    new = table.get(key) or FILL.get(key) or flip(r, g, b)
    if tok.lower().startswith('rgb'):
        nr, ng, nb = int(new[0:2], 16), int(new[2:4], 16), int(new[4:6], 16)
        return f'rgba({nr}, {ng}, {nb}, {a})' if a is not None else f'rgb({nr}, {ng}, {nb})'
    return '#' + new + (a.upper() if isinstance(a, str) and not tok.lower().startswith('rgb') else '')


def role_of(prop):
    if prop.startswith('--'):
        if 'focus' in prop: return 'fill'
        if 'link' in prop: return 'text'
        return 'text' if re.search(r'ink|muted|text', prop) else 'fill'
    return 'text' if prop in TEXT_PROPS else 'fill'


def split_decls(body):
    out, depth, cur = [], 0, ''
    for ch in body:
        if ch == '(': depth += 1
        elif ch == ')': depth -= 1
        if ch == ';' and depth == 0:
            out.append(cur); cur = ''
        else:
            cur += ch
    out.append(cur)
    return [d.strip() for d in out if d.strip()]


def split_selectors(sel):
    out, depth, cur = [], 0, ''
    for ch in sel:
        if ch in '([': depth += 1
        elif ch in ')]': depth -= 1
        if ch == ',' and depth == 0:
            out.append(cur); cur = ''
        else:
            cur += ch
    out.append(cur)
    return [s.strip() for s in out if s.strip()]


def scope(sel):
    s = sel.strip()
    if s.startswith(':root'):
        return SCOPE + s[5:]
    if s.startswith('html'):
        return SCOPE + s[4:]
    return SCOPE + ' ' + s


def dark_rules(css):
    """Return dark-scoped copies of every colour rule in css."""
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    out, i = [], 0
    while i < len(css):
        j = css.find('{', i)
        if j < 0: break
        head = css[i:j].strip()
        # find the matching brace
        depth, k = 1, j + 1
        while depth and k < len(css):
            if css[k] == '{': depth += 1
            elif css[k] == '}': depth -= 1
            k += 1
        body = css[j + 1:k - 1]
        i = k
        if head.startswith('@media') or head.startswith('@supports'):
            inner = dark_rules(body)
            if inner: out.append(f'{head} {{\n{inner}\n}}')
            continue
        if head.startswith('@'):  # @font-face, @keyframes, @page
            continue
        if '.sheet' in head or 'highlight(' in head or 'data-theme' in head:
            continue  # the report preview, and rules already written for dark
        decls = []
        for d in split_decls(body):
            if ':' not in d: continue
            prop, val = d.split(':', 1)
            prop = prop.strip().lower()
            if 'url(' in val or not COLOR.search(val): continue
            role = role_of(prop)
            decls.append(f'{prop}: ' + COLOR.sub(lambda m: map_color(m.group(0), role), val.strip()))
        if decls:
            sels = ', '.join(scope(s) for s in split_selectors(head))
            out.append(f'{sels} {{ {"; ".join(decls)}; }}')
    return '\n'.join(out)


BASE = f'{SCOPE} {{ color-scheme: dark; }}'


def build_page(path):
    html = path.read_text()
    html = re.sub(r'\n?<style id="wwt-dark">.*?</style>', '', html, flags=re.S)
    head_end = html.index('</head>')
    css = ''.join(m.group(1) for m in re.finditer(r'<style[^>]*>(.*?)</style>', html[:head_end], re.S))
    css = re.sub(r'url\((["\']?)data:[^)]*\1\)', 'url()', css)  # skip inlined fonts and images
    block = f'<style id="wwt-dark">\n/* Generated by tools/build-dark-theme.py from the light styles above. Do not edit by hand. */\n{BASE}\n{dark_rules(css)}\n</style>\n'
    html = html[:head_end] + block + html[head_end:]
    path.write_text(html)


def build_theme_css():
    p = ROOT / 'assets/theme.css'
    css = p.read_text().split('\n/* dark theme */')[0].rstrip() + '\n'
    p.write_text(css + '\n/* dark theme */\n/* Generated by tools/build-dark-theme.py. Do not edit by hand. */\n' + dark_rules(css) + '\n')


if __name__ == '__main__':
    build_theme_css()
    for page in PAGES:
        build_page(ROOT / page)
        print('built', page)

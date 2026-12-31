"""Package Standard Ebooks source repositories as EPUB files plus catalog.json.

Usage: python3 -I tools/build_books.py SOURCE_FOLDER
SOURCE_FOLDER holds clones of github.com/standardebooks/<book>. Needs
Python 3 and Playwright with Chromium, which draws the small cover images.
"""
import html, json, re, sys, zipfile
from pathlib import Path
import xml.etree.ElementTree as ET
from playwright.sync_api import sync_playwright

src, root = Path(sys.argv[1]), Path(__file__).resolve().parent.parent
O, D = '{http://www.idpf.org/2007/opf}', '{http://purl.org/dc/elements/1.1/}'
CONTAINER = '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="epub/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'
plain = lambda s: re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', '', html.unescape(s or ''))).strip()
catalog = []

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={'width': 400, 'height': 600})
    for folder in sorted(x for x in src.iterdir() if (x / 'src/epub/content.opf').exists()):
        slug, epub = folder.name, folder / 'src/epub'
        opf = (epub / 'content.opf').read_text('utf-8')
        meta = ET.fromstring(opf).find(O + 'metadata')
        props = lambda k: [m.text.strip() for m in meta.findall(O + 'meta') if m.get('property') == k and m.text]
        refines = {(m.get('refines'), m.get('property'), m.text) for m in meta.findall(O + 'meta')}
        cover = root / 'covers' / f'{slug}.jpg'
        page.goto((epub / 'images/cover.svg').resolve().as_uri())
        page.wait_for_timeout(120)
        page.screenshot(path=str(cover), type='jpeg', quality=72)
        new = opf.replace('images/cover.svg', 'images/cover.jpg')
        new = re.sub(r'(<item\b[^>]*images/cover\.jpg[^>]*?media-type=")[^"]+', r'\1image/jpeg', new)
        with zipfile.ZipFile(root / 'books' / f'{slug}.epub', 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
            z.writestr('mimetype', 'application/epub+zip', zipfile.ZIP_STORED)
            z.writestr('META-INF/container.xml', CONTAINER)
            z.writestr('epub/content.opf', new)
            z.write(cover, 'epub/images/cover.jpg')
            for f in sorted(epub.rglob('*')):
                rel = f.relative_to(epub).as_posix()
                if f.is_file() and not f.is_symlink() and rel not in ('content.opf', 'images/cover.svg'):
                    z.write(f, 'epub/' + rel)
        catalog.append({
            'id': slug, 'title': meta.find(D + 'title').text,
            'author': ' and '.join(c.text for c in meta.findall(D + 'creator')),
            'translator': ', '.join(c.text for c in meta.findall(D + 'contributor') if ('#' + (c.get('id') or ''), 'role', 'trl') in refines),
            'genres': props('schema:genre'), 'subjects': [s.text for s in meta.findall(D + 'subject')],
            'summary': (props('schema:abstract') or [''])[0], 'about': plain((meta.findtext(D + 'description') or '').split('</p>')[0]),
            'words': int((props('schema:wordCount') or [0])[0]), 'ease': float((props('schema:educationalLevel') or [60])[0]),
            'size': (root / 'books' / f'{slug}.epub').stat().st_size})
    browser.close()
(root / 'catalog.json').write_text(json.dumps(catalog, ensure_ascii=False, indent=0), 'utf-8')
print(len(catalog), 'books,', sum(b['size'] for b in catalog) // 10**6, 'MB')

"""Build only the public archive from the existing verified publication set."""
import hashlib
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'private'))
import render as r
from render import anchor, e, star, SITE


def shell(title, body, base, active, version):
    nav = ''.join(f'<a href="{base}{path}"' + (' aria-current="page"' if key == active else '') + f'>{text}</a>'
                  for key, path, text in [('archive', '', '按天归档'), ('favorites', 'favorites/', '我的收藏')])
    full_title = title + ' · 小闻'
    return f'''<!doctype html>
<html lang="zh-CN" data-base="{base}" data-version="{version}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="referrer" content="no-referrer">
<title>{e(full_title)}</title>
<link rel="icon" href="{base}assets/radar.svg" type="image/svg+xml">
<script src="{base}assets/theme.js?v={version}"></script>
<link rel="stylesheet" href="{base}assets/site.css?v={version}">
<script src="{base}assets/site.js?v={version}" defer></script>
</head>
<body>
<a class="skip" href="#main">跳到正文</a>
<header class="site-header"><div class="wrap header-grid">
<a class="brand" href="{base}"><img src="{base}assets/radar.svg" width="34" height="34" alt=""><span>小闻<small>AI RADAR</small></span></a>
<nav aria-label="主导航">{nav}</nav><button type="button" class="theme" id="theme" aria-label="切换深色模式" aria-pressed="false">◐</button>
</div></header>

<main id="main" class="wrap">{body}</main>

<div id="notice" class="notice" role="status" aria-live="polite" hidden></div>
</body>
</html>
'''


def redirect(url):
    return f'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta http-equiv="refresh" content="0;url={e(url)}"><title>小闻</title>{anchor(url, "继续阅读")}</html>\n'


def cards(entries, base):
    rows = []
    for doc in sorted(entries, key=lambda d: (d['type'] != 'daily', -int(d['id'][11:17]))):
        style = ' daily' if doc['type'] == 'daily' else ''
        rows.append(f'''<article class="entry{style}"><div class="entry-text">
<div class="eyebrow">{'文章' if doc['type'] == 'topic' else r.KINDS[doc['type']]} · {r.time_html(doc['generatedAt'])}</div>
<h3>{anchor(base + r.detail(doc), doc['title'])}</h3></div>{star(doc['id'])}</article>''')
    return '<div class="entries">' + ''.join(rows) + '</div>'


def build():
    release = json.loads((SITE / 'edition.json').read_text())
    _, approved = r.load_records()
    docs = [d for d in approved if d['id'] in release['entries']]
    if r.catalog(docs) != release['entries']:
        raise ValueError('公开目录与审核记录不一致')
    digest = hashlib.sha256(Path(__file__).read_bytes())
    for path in sorted((SITE / 'assets').iterdir()):
        digest.update(path.read_bytes())
    version = digest.hexdigest()[:16] + '-' + release['version']
    files = {'topics/index.html': redirect('../')}
    dates = r.group_docs(docs, lambda doc: [r.day(doc)])
    for path, base in [('index.html', './'), ('archive/index.html', '../')]:
        body = r.heading('按天归档')
        for date in sorted(dates, reverse=True):
            entries = dates[date]
            link = anchor(base + r.archive_path(entries[0]), r.date_cn(date))
            body += f'<section class="day"><h2>{link}</h2>{cards(entries, base)}</section>'
        files[path] = shell('按天归档', body, base, 'archive', version)
    for date, entries in dates.items():
        base = '../../../../'
        title = r.date_cn(date)
        files[r.archive_path(entries[0]) + 'index.html'] = shell(title, r.heading(title) + cards(entries, base), base, 'archive', version)
        for doc in entries:
            body = re.sub(r'<div class="tags[^>]*>.*?</div>', '', r.article(doc, base + '../'))
            body = body.replace('<div class="eyebrow">专题</div>', '')
            files[r.detail(doc) + 'index.html'] = shell(doc['title'], body, base + '../', 'archive', version)
    for slug, records in r.topic_index(docs).items():
        doc = records[0]
        item = r.topic_item(slug, doc)
        files[f'topics/{slug}/index.html'] = redirect('../../' + r.detail(doc) + ('#' + item['id'] if item else ''))
    body = r.heading('我的收藏', '仅保存在此浏览器。') + '''
<p id="favorites-status" class="muted" aria-live="polite"></p>
<div id="favorites-list" class="entries" tabindex="-1"></div>'''
    files['favorites/index.html'] = shell('我的收藏', body, '../', 'favorites', version)
    r.write_files(SITE, files)


if __name__ == '__main__':
    build()

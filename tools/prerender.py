#!/usr/bin/env python3
"""build.py가 만든 페이지를 헤드리스 브라우저로 한 번 그려서, 그 결과 HTML을 페이지 안에 미리 넣어 둡니다.
자바스크립트를 돌리지 않는 검색엔진(네이버 등)도 본문을 읽을 수 있고, 첫 화면이 바로 보입니다.

사용법:  pip install playwright && python -m playwright install chromium
        python3 tools/build.py && python3 tools/prerender.py
"""
import functools
import http.server
import os
import re
import sys
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
from build import PAGES, ACCOUNT_PAGES  # noqa: E402

MARK = '<div id="dc-root"><!--PRERENDER--></div>'


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    handler = functools.partial(Quiet, directory=str(ROOT))
    httpd = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd


def main():
    httpd = serve()
    base = f'http://127.0.0.1:{httpd.server_address[1]}/'
    chrome = os.environ.get('CHROME_PATH')
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=chrome) if chrome else p.chromium.launch()
        page = browser.new_page(viewport={'width': 1440, 'height': 900})
        for _, (out, _, _) in PAGES.items():
            path = ROOT / out
            if out in ('lab-project.html', 'lab-detail.html', 'news-post.html'):
                print('건너뜀(주소의 질의로 내용이 정해지거나 이동 페이지):', out)
                continue
            if out in ACCOUNT_PAGES:
                print('건너뜀(로그인 상태에 따라 내용이 바뀌는 페이지):', out)
                continue
            text = path.read_text(encoding='utf-8')
            if MARK not in text:
                print('건너뜀(이미 사전 렌더링됨 — build.py를 먼저 실행하세요):', out)
                continue
            page.goto(base + out, wait_until='load')
            page.wait_for_selector('#dc-root[data-dc-ready]')
            try:
                page.wait_for_load_state('networkidle', timeout=15000)
            except Exception:
                pass
            inner = page.eval_on_selector('#dc-root', '''el => {
              el.querySelectorAll('[data-rv]').forEach(function (n) {
                n.removeAttribute('data-rv');
                n.removeAttribute('data-rv-delay');
                n.style.animationDelay = '';
                if (!n.getAttribute('style')) n.removeAttribute('style');
              });
              return el.innerHTML;
            }''')
            if '{{' in re.sub(r'<script.*?</script>', '', inner, flags=re.S):
                raise SystemExit(f'{out}: 치환되지 않은 {{{{ }}}} 가 남아 있습니다')
            path.write_text(text.replace(MARK, f'<div id="dc-root">{inner}</div>'), encoding='utf-8')
            print('사전 렌더링:', out, f'{len(inner):,}자')
        browser.close()
    httpd.shutdown()


if __name__ == '__main__':
    main()

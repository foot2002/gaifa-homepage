#!/usr/bin/env python3
"""공개 회원사·실증 랩·성과 사례·소식·조직 임원을 받아 assets/snapshot.js에 저장합니다.
랩은 누구나 볼 수 있는 이름·단계·산업 분류만 받습니다(lab_list). 상세 내용은 회원사 로그인 뒤 사이트가 직접 받습니다.

사용법:  python3 tools/snapshot.py
실패하면 기존 snapshot.js를 그대로 두고 경고만 출력합니다.
파일이 없으면 빈 스냅숏을 만듭니다.
"""
import json
import re
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG = ROOT / 'assets' / 'supabase-config.js'
OUT = ROOT / 'assets' / 'snapshot.js'
QUERIES = {
    'members': (
        'members?select=id,name,name_en,short_name,member_type,relation,grade,'
        'layers,summary,logo_url,website,sort_order&order=sort_order.asc,name.asc'
    ),
    'lab_projects': 'rpc/lab_list',
    'cases': 'cases?select=*&order=sort_order.asc',
    'posts': (
        'posts?select=id,category,title,summary,cover_url,event_start,event_end,'
        'location,date_label,pinned,published_at,attachments,attachment_url,attachment_name'
        '&order=pinned.desc,published_at.desc'
    ),
    'officers': (
        'officers?select=id,role,name,org,prev,sort_order&order=sort_order.asc,name.asc'
    ),
}


def read_config():
    text = CONFIG.read_text(encoding='utf-8')
    url = re.search(r"url:\s*'([^']*)'", text)
    key = re.search(r"key:\s*'([^']*)'", text)
    if not url or not key or not url.group(1) or not key.group(1):
        raise RuntimeError('supabase-config.js에서 url·key를 읽지 못했습니다')
    return url.group(1).rstrip('/'), key.group(1)


def fetch_rows(url, key, query, label):
    is_rpc = query.startswith('rpc/')
    req = urllib.request.Request(
        url + '/rest/v1/' + query,
        data=b'{}' if is_rpc else None,
        method='POST' if is_rpc else 'GET',
        headers={'apikey': key, 'Accept': 'application/json', 'Content-Type': 'application/json'},
    )
    with urllib.request.urlopen(req, timeout=30) as res:
        data = json.loads(res.read().decode('utf-8'))
    if not isinstance(data, list):
        raise RuntimeError(label + ' 응답이 배열이 아닙니다')
    return data


def write_snapshot(payload):
    OUT.write_text(
        'window.GAIFA_SNAPSHOT = ' + json.dumps(payload, ensure_ascii=False) + ';\n',
        encoding='utf-8',
    )


def write_empty():
    write_snapshot({'generated_at': '', 'members': [], 'lab_projects': [], 'cases': [], 'posts': [], 'officers': []})


def main():
    try:
        url, key = read_config()
        payload = {
            'generated_at': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),
        }
        for name, query in QUERIES.items():
            payload[name] = fetch_rows(url, key, query, name)
        write_snapshot(payload)
        print(
            '생성: assets/snapshot.js',
            f"(회원사 {len(payload['members'])}곳, 랩 {len(payload['lab_projects'])}건, 사례 {len(payload['cases'])}건, 소식 {len(payload['posts'])}건, 임원 {len(payload['officers'])}명)",
        )
    except (OSError, RuntimeError, ValueError, urllib.error.URLError, json.JSONDecodeError) as err:
        print('경고: 스냅숏을 갱신하지 못했습니다:', err, file=sys.stderr)
        if OUT.exists():
            print('기존 assets/snapshot.js를 유지합니다', file=sys.stderr)
        else:
            write_empty()
            print('빈 assets/snapshot.js를 만들었습니다', file=sys.stderr)


if __name__ == '__main__':
    main()

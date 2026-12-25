#!/usr/bin/env python3
"""src/*.dc.html(디자인 시안 원본)을 정적 웹사이트 HTML로 변환합니다.

사용법:  python3 tools/snapshot.py && python3 tools/build.py
결과:    저장소 루트에 index.html 등 페이지, assets/components.js 생성
이후 사전 렌더링(검색 노출·빠른 첫 화면):  python3 tools/prerender.py
"""
import html
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'src'

SITE_NAME = '(사)글로벌AI풀스택협회 GAIFA'
SITE_URL = 'https://gaifa.or.kr'  # 공유 미리보기(og:url·og:image)와 sitemap.xml에 쓰입니다

# 원본 파일 → 배포 파일, 페이지 제목, 설명
PAGES = {
    'Main': ('index.html', '글로벌AI풀스택협회 GAIFA', 'AI 반도체부터 인프라·클라우드, AI 모델, 데이터, 산업 응용까지 — 한국 AI 기업이 하나의 풀스택으로 결합해 함께 실증하고 세계로 나아갑니다.'),
    'About': ('about.html', '협회 소개', '설립 취지, 한눈에 보는 GAIFA, 조직과 임원, 연혁과 2027 사업 일정, 경영 공시, 오시는 길.'),
    'FullStack': ('fullstack.html', 'K-AI 풀스택', '5계층 K-AI 풀스택 아키텍처와 산업별 표준 패키지, 표준·인증 로드맵.'),
    'LabIntro': ('lab.html', '리빙랩 소개', '수요기관이 랩을 올리고, 회원사가 팀을 꾸려 실증하고, 진행 단계와 성과가 공개되는 GAIFA 리빙랩.'),
    'LivingLab': ('lab-board.html', '랩 보드', '모집 중인 실증 랩과 진행 단계, 공개된 성과를 한 보드에서 확인하세요.'),
    'LabProject': ('lab-project.html', '실증 랩', '사무국이 게시한 실증 랩의 문제 정의, 계층별 팀 구성, 진행 기록과 성과.'),
    'LabDetail': ('lab-detail.html', '랩 상세 — 트랙 02 제조 AI 풀스택', '제조 현장의 AI 풀스택 실증 랩: 문제 정의, 계층별 참여 슬롯, 진행 기록.'),
    'LabPropose': ('lab-propose.html', '랩 제안하기', '3단계로 실증 랩을 제안하면 사무국이 계층 구성과 팀 매칭을 돕습니다.'),
    'Members': ('members.html', '회원사', '회원사 디렉토리, 검증 사례, 등급별 회비와 혜택, 가입 문의.'),
    'MemberDetail': ('member-detail.html', '회원사 상세 — 미소정보기술', '회원사의 계층 역할, 핵심 역량, 실적과 참여 패키지.'),
    'Global': ('global.html', '글로벌 · Global', 'K-AI Full-Stack packages for global partners: one coalition, one contract, verified in Korea.'),
    'Insight': ('insight.html', '인사이트', '간담회 기록, 정책 제안·백서, 공급망 인텔리전스, 국·영문 뉴스레터.'),
    'News': ('news.html', '소식', '협회 공지, 행사, 보도자료와 일정.'),
    'NewsPost': ('news-post.html', '소식', '협회 공지, 소식, 행사 안내'),
    'Privacy': ('privacy.html', '개인정보처리방침', '(사)글로벌AI풀스택협회 개인정보처리방침'),
    'Login': ('login.html', '로그인', '회원사 계정으로 로그인하면 랩 상세 내용을 보고 참여 신청을 할 수 있습니다.'),
    'Signup': ('signup.html', '회원가입', '회원사 임직원을 위한 사이트 계정. 사무국이 소속을 확인해 승인합니다.'),
    'Account': ('account.html', '내 계정', '계정 상태와 랩 열람 권한, 비밀번호 변경.'),
}
# 로그인 상태에 따라 내용이 바뀌는 페이지: 사이트맵·사전 렌더링에서 뺍니다
ACCOUNT_PAGES = {'login.html', 'signup.html', 'account.html'}
COMPONENTS = ['SiteNav', 'SiteFooter']

BLOBS = {
    'd727998a3cbfe7adb50ab04467828e3a': 'gaifa-symbol.png',
    'b02b5d7c5cad62e0cb3a0752752215ba': 'misoinfotech.png',
    '15c335185a8c5dcc34451124cceb5f32': 'megazone.png',
    '4ddfdbc23577d6cd645bceb06857af70': 'personaai.png',
    '49add96d9cffe240a86069306e9a1b91': 'upstage.png',
    '8ecc54577f4be25a95a391177ef564d0': 'hyperaccel.png',
    '1177bb93318e45db947a90fda0a6d7f6': 'mediq.png',
    '21e54649d15027bbcb7332f5ddc2ac78': 'metadx.png',
    '9bb790635ea463ddd8504635d29c4617': 'thesafepartners.png',
}


FONT_SWAPS = [
    # 본문: Pretendard / 제목·숫자·영문 라벨: Paperlogy
    ("font-family:'Noto Sans KR',system-ui,sans-serif", 'font-family:var(--f-body)'),
    ("font-family:'Space Grotesk',sans-serif", 'font-family:var(--f-display)'),
    ('font-family="Space Grotesk, sans-serif"', 'font-family="Paperlogy, Pretendard Variable, sans-serif"'),
]


def rewrite_fonts(text):
    for a, b in FONT_SWAPS:
        text = text.replace(a, b)
    if 'Space Grotesk' in text or 'Noto Sans KR' in text:
        left = re.findall(r'.{0,40}(?:Space Grotesk|Noto Sans KR).{0,20}', text)
        raise SystemExit(f'바꾸지 못한 글꼴 지정이 남아 있습니다: {left[:3]}')
    return text


def rewrite_links(text):
    text = rewrite_fonts(text)

    def page(m):
        name = m.group(1)
        if name not in PAGES:
            raise SystemExit(f'알 수 없는 페이지 링크: {m.group(0)}')
        return PAGES[name][0]
    text = re.sub(r'/([A-Za-z]+)\.dc\.html', page, text)

    def blob(m):
        bid = m.group(1)
        if bid not in BLOBS:
            raise SystemExit(f'알 수 없는 이미지: {bid}')
        return 'assets/img/' + BLOBS[bid]
    return re.sub(r'/_blob/([0-9a-f]{32})', blob, text)


def parse(name):
    src = (SRC / f'{name}.dc.html').read_text(encoding='utf-8')
    xdc = re.search(r'<x-dc>(.*)</x-dc>', src, re.S).group(1)
    hm = re.search(r'<helmet>(.*?)</helmet>', xdc, re.S)
    helmet = hm.group(1).strip() if hm else ''
    tpl = (xdc[:hm.start()] + xdc[hm.end():]) if hm else xdc
    sm = re.search(r'<script type="text/x-dc"[^>]*>(.*?)</script>', src, re.S)
    logic = sm.group(1).strip() if sm else 'class Component extends DCLogic {}'
    return rewrite_links(helmet), rewrite_links(tpl.strip()), rewrite_links(logic)


def split_helmet(helmet):
    """helmet을 (외부 link 태그 목록, 나머지)로 나눕니다. 구글 폰트 링크는 버립니다(글꼴은 사이트에 직접 포함)."""
    links = [l for l in re.findall(r'<link[^>]*>', helmet) if 'fonts.g' not in l]
    rest = re.sub(r'<link[^>]*>', '', helmet).strip()
    return links, rest


def logic_js(name, logic, template_expr):
    if 'class Component' not in logic:
        raise SystemExit(f'{name}: Component 클래스를 찾지 못했습니다')
    return (f"DC.register({json.dumps(name)}, {template_expr}, (function () {{\n"
            f"{logic}\nreturn Component;\n}})());")


FONT_LINKS = """<link rel="preload" href="assets/fonts/paperlogy/Paperlogy-8ExtraBold.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="assets/fonts/paperlogy/paperlogy.css">"""

BASE_CSS = """<style>
:root{--f-body:'Pretendard Variable',Pretendard,-apple-system,BlinkMacSystemFont,system-ui,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;--f-display:'Paperlogy','Pretendard Variable',Pretendard,system-ui,sans-serif}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{margin:0;background:#070B24;font-family:var(--f-body)}
h1,h2{font-family:var(--f-display);font-weight:800;letter-spacing:-.02em;word-break:keep-all;text-wrap:balance}
h1{line-height:1.24!important}
button,input,textarea,select{font-family:inherit}
.dc-import{display:block}
#dc-root{min-height:100vh;background:#F6F7FB;overflow-x:clip}
img{max-width:100%}
@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;scroll-behavior:auto!important}}
.dc-import[data-name="SiteNav"]{display:block;height:var(--nav-h,72px)}
section[id]{scroll-margin-top:calc(var(--nav-h,72px) + 76px)}
[data-rv]{opacity:0;transform:translateY(28px)}
[data-rv="in"]{animation:gaifa-rise 1.55s cubic-bezier(.22,1,.36,1) both}
[data-rv="shown"]{opacity:1;transform:none;animation:none}
@keyframes gaifa-rise{from{opacity:0;transform:translateY(28px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){[data-rv]{opacity:1!important;transform:none!important;filter:none!important;animation:none!important}}
html[lang=en] .gn-name{display:block;max-width:190px;font-size:15px!important;line-height:1.2}
@media (max-width:1199px){html[lang=en] nav.gn{gap:10px!important}html[lang=en] .gn-menu{gap:12px!important}html[lang=en] .gn-name{max-width:150px}}
.subnav{position:sticky;top:var(--nav-h,72px);z-index:40;background:rgba(246,247,251,.9);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border-bottom:1px solid rgba(15,23,70,.06);box-shadow:0 10px 28px rgba(15,23,70,.04)}
.subnav .wrap{display:flex;flex-wrap:wrap;gap:8px;padding-top:14px;padding-bottom:14px}
.subnav .tab{appearance:none;border:1px solid rgba(15,23,70,.08);background:#fff;color:#2A3158;font:inherit;font-weight:750;font-size:15px;letter-spacing:-.01em;padding:11px 18px;border-radius:999px;cursor:pointer;text-decoration:none;box-shadow:0 1px 2px rgba(15,23,70,.05);transition:transform .2s,box-shadow .2s,background .2s,color .2s}
.subnav .tab:hover{background:#fff;color:#070B24;transform:translateY(-2px);box-shadow:0 10px 22px rgba(15,23,70,.1);opacity:1}
.subnav .tab.on{background:linear-gradient(180deg,#24306e,#070B24);color:#fff;border-color:transparent;box-shadow:0 10px 24px rgba(7,11,36,.28),inset 0 1px 0 rgba(255,255,255,.18)}
.pico{width:38px;height:38px;border-radius:12px;background:#F2F4F8;color:#0B1030;display:inline-flex;align-items:center;justify-content:center;flex:none}
.pico svg{display:block}
.case{position:relative;display:flex;flex-direction:column;gap:14px;padding:22px;border-radius:18px;background:#fff;border:1px solid rgba(11,16,48,.08);box-shadow:0 1px 0 rgba(255,255,255,.9) inset}
.case-top{display:flex;align-items:center;gap:12px}
.case-tag{font-size:14px;font-weight:700;letter-spacing:.04em;color:#5C657F}
.case-co{margin-top:auto;padding-top:12px;border-top:1px solid #EEF0F5;font-size:14px;font-weight:750;color:#0B1030}
.case h3{margin:4px 0 0;font-family:var(--f-display);font-size:18px;line-height:1.4;font-weight:800;letter-spacing:-.03em;color:#0B1030}
.case p{margin:0;font-size:15px;line-height:1.65;color:#5C657F}
.prog,.phase,.benefit,.kpi{display:flex;flex-direction:column;gap:10px;background:#fff;border:1px solid rgba(11,16,48,.08);border-radius:18px;padding:22px}
.phase{background:#F6F7FB}
.prog .idx,.phase .kicker,.benefit .kicker,.kpi .kicker{font-size:14px;font-weight:700;letter-spacing:.08em;color:#8A91A8}
.prog h3,.phase h3{margin:6px 0 0;font-size:18px;font-weight:800;letter-spacing:-.03em}
.prog p,.phase p,.benefit p{margin:0;font-size:15px;line-height:1.7;color:#5C657F}
.person{display:flex;gap:14px;align-items:flex-start;background:#fff;border:1px solid rgba(11,16,48,.08);border-radius:18px;padding:18px}
.avatar{flex:0 0 46px;height:46px;border-radius:14px;background:#0B1030;color:#fff;display:flex;align-items:center;justify-content:center;font-family:var(--f-display);font-weight:800;font-size:16px}
.person .role{font-size:13px;font-weight:700;letter-spacing:.06em;color:#8A91A8}
.person .name{margin-top:3px;font-size:17px;font-weight:800;letter-spacing:-.03em}
.person .org{margin-top:4px;font-size:14px;line-height:1.5;color:#3E4664}
.person .prev{margin-top:2px;font-size:14px;line-height:1.45;color:#8A91A8}
.bed{display:flex;flex-direction:column;gap:12px;padding:22px;border-radius:18px;background:#fff;border:1px solid rgba(11,16,48,.08)}
.bed h3{margin:2px 0 0;font-size:17px;font-weight:800;letter-spacing:-.03em}
.bed p{margin:0;font-size:14px;line-height:1.65;color:#5C657F}
.bed .state{margin-top:auto;font-size:14px;font-weight:700;color:#0B1030;display:flex;align-items:center;gap:7px}
.bed .state::before{content:"";width:6px;height:6px;border-radius:50%;background:#FF8A1F}
.mcard{display:flex;flex-direction:column;gap:12px;min-height:176px;padding:16px 16px 14px;background:#fff;border:1px solid rgba(11,16,48,.08);border-radius:18px;text-decoration:none;color:inherit}
.mcard-logo{height:52px;display:flex;align-items:center}
.mcard-logo img{height:30px;width:auto;max-width:156px;object-fit:contain;object-position:left center}
.brand{display:flex;align-items:center;gap:10px;min-width:0}
.brand-mark{flex:none;width:34px;height:34px;border-radius:10px;background:#0B1030;color:#fff;display:flex;align-items:center;justify-content:center;font-family:var(--f-display);font-size:13px;font-weight:800;letter-spacing:.04em}
.brand-name{font-weight:800;font-size:16px;letter-spacing:-.03em;color:#0B1030;line-height:1.25}
.mcard-desc{font-size:14px;line-height:1.55;color:#5C657F}
.mcard-meta{margin-top:auto;display:flex;justify-content:space-between;align-items:center;gap:8px}
.pill{font-size:13px;font-weight:700;color:#3A4268;background:#F3F5F8;padding:4px 8px;border-radius:999px}
.ly{display:inline-flex;align-items:center;gap:5px;font-family:var(--f-display);font-size:13px;font-weight:700;color:#3A4268}
.ly::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--c,#0B1030)}
.soft{background:#F7F8FB;border:1px solid rgba(11,16,48,.06);border-radius:16px}
.kpi .val{margin-top:8px;font-family:var(--f-display);font-size:20px;font-weight:700;color:#C5CADB}
.gf-in{padding:12px;border-radius:10px;border:1px solid #D5D9EA;font:inherit;font-size:15px;background:#fff;color:#0B1030;width:100%;box-sizing:border-box}
.gf-in:focus,.fld:focus{outline:2px solid #4F5BFF;outline-offset:1px;border-color:#4F5BFF}
.gf-hp{position:absolute!important;left:-9999px!important;top:auto;width:1px;height:1px;opacity:0;pointer-events:none}
.gf-consent{margin-top:14px;display:flex;gap:10px;align-items:flex-start;font-size:14px;line-height:1.6;color:#2B3256;cursor:pointer}
.gf-consent input{margin-top:4px;flex:none;width:16px;height:16px}
.gf-consent small{display:block;margin-top:2px;color:#6B7393;font-size:14px;line-height:1.55}
.gf-err{margin-top:12px;padding:12px 14px;border-radius:10px;background:#FFF1EC;border:1px solid #FFC9B5;color:#9A2B0B;font-size:14px;line-height:1.6}
.gf-err a{color:#9A2B0B;font-weight:700;text-decoration:underline}
.gf-ok{margin-top:16px;padding:22px;border-radius:16px;background:#ECFBF7;border:1px solid #BDEFE3;color:#0D5C52;text-align:center;font-size:15px;line-height:1.7}
.gf-ok b{display:block;margin-bottom:4px;font-size:18px;color:#0B3F38}
</style>"""


def build():
    head_links = []
    comp_css = []
    comp_js = ['/* 자동 생성 파일입니다. src/SiteNav.dc.html, src/SiteFooter.dc.html 을 고친 뒤 tools/build.py 를 다시 실행하세요. */']
    for c in COMPONENTS:
        helmet, tpl, logic = parse(c)
        links, rest = split_helmet(helmet)
        head_links += links
        if rest:
            comp_css.append(rest)
        comp_js.append(logic_js(c, logic, json.dumps(tpl, ensure_ascii=False)))
    (ROOT / 'assets' / 'components.js').write_text('\n\n'.join(comp_js) + '\n', encoding='utf-8')

    for name, (out, title, desc) in PAGES.items():
        helmet, tpl, logic = parse(name)
        links, rest = split_helmet(helmet)
        seen, all_links = set(), []
        for l in head_links + links:
            key = re.sub(r'\s+', ' ', l)
            if key not in seen:
                seen.add(key)
                all_links.append(l)
        full_title = title if name == 'Main' else f'{title} | {SITE_NAME}'
        og_url = f'<meta property="og:url" content="{SITE_URL}/{"" if out == "index.html" else out}">\n' if SITE_URL else ''
        page = f"""<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(full_title)}</title>
<meta name="description" content="{html.escape(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{html.escape(SITE_NAME)}">
<meta property="og:title" content="{html.escape(full_title)}">
<meta property="og:description" content="{html.escape(desc)}">
<meta property="og:image" content="{SITE_URL}/assets/img/gaifa-og.png">
{og_url}<meta name="theme-color" content="#070B24">
<link rel="icon" type="image/png" href="assets/img/gaifa-symbol.png">
{FONT_LINKS}
{chr(10).join(all_links)}
{BASE_CSS}
{chr(10).join(comp_css)}
{rest}
<script src="assets/i18n-dict.js"></script>
<script src="assets/i18n-extra.js"></script>
<script src="assets/i18n-forms.js"></script>
<script src="assets/i18n-en.js"></script>
<script src="assets/supabase-config.js"></script>
<script src="assets/snapshot.js"></script>
<script src="assets/gaifa-auth.js"></script>
<script src="assets/gaifa-api.js"></script>
<script src="assets/dc-lite.js"></script>
<script src="assets/components.js"></script>
</head>
<body>
<div id="dc-root"><!--PRERENDER--></div>
<template id="dc-page">
{tpl}
</template>
<noscript><p style="padding:24px;font-family:sans-serif;background:#fff">이 페이지의 움직이는 인포그래픽과 메뉴를 보려면 자바스크립트를 켜 주세요.</p></noscript>
<script>
{logic_js(name, logic, "document.getElementById('dc-page').content")}
DC.mount({json.dumps(name)}, document.getElementById('dc-root'));
if (location.hash) {{ var t = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (t) t.scrollIntoView(); }}
</script>
</body>
</html>
"""
        (ROOT / out).write_text(page, encoding='utf-8')
        print('생성:', out)

    (ROOT / 'lab-detail.html').write_text("""<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="0;url=lab-project.html?p=track-02">
<title>트랙 02 페이지로 이동합니다 | """ + SITE_NAME + """</title>
<script>location.replace('lab-project.html?p=track-02');</script>
</head>
<body>
<p style="padding:24px;font-family:sans-serif"><a href="lab-project.html?p=track-02">트랙 02 페이지로 이동합니다</a></p>
</body>
</html>
""", encoding='utf-8')
    print('생성: lab-detail.html')

    skip_sitemap = {'lab-detail.html', 'lab-project.html', 'news-post.html'} | ACCOUNT_PAGES
    urls = ''.join(
        f'  <url><loc>{SITE_URL}/{"" if o == "index.html" else o}</loc></url>\n'
        for o, _, _ in PAGES.values() if o not in skip_sitemap
    )
    snap_path = ROOT / 'assets' / 'snapshot.js'
    if snap_path.exists():
        snap_text = snap_path.read_text(encoding='utf-8')
        snap_m = re.search(r'window\.GAIFA_SNAPSHOT\s*=\s*(\{.*\})\s*;', snap_text, re.S)
        if snap_m:
            try:
                snap = json.loads(snap_m.group(1))
            except json.JSONDecodeError:
                snap = {}
            for row in snap.get('members') or []:
                mid = row.get('id')
                if mid:
                    urls += f'  <url><loc>{SITE_URL}/member-detail.html?id={html.escape(str(mid), quote=True)}</loc></url>\n'
            for row in snap.get('lab_projects') or []:
                key = row.get('slug') or row.get('id')
                if key:
                    urls += f'  <url><loc>{SITE_URL}/lab-project.html?p={html.escape(str(key), quote=True)}</loc></url>\n'
            for row in snap.get('posts') or []:
                pid = row.get('id')
                if pid:
                    urls += f'  <url><loc>{SITE_URL}/news-post.html?id={html.escape(str(pid), quote=True)}</loc></url>\n'
    (ROOT / 'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls + '</urlset>\n', encoding='utf-8')
    (ROOT / 'robots.txt').write_text(f'User-agent: *\nAllow: /\nDisallow: /admin.html\nDisallow: /account.html\nSitemap: {SITE_URL}/sitemap.xml\n', encoding='utf-8')
    print('생성: sitemap.xml, robots.txt')


if __name__ == '__main__':
    build()

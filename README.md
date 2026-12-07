# (사)글로벌AI풀스택협회 GAIFA 홈페이지

리빙랩(실증 과제 보드) 기능을 갖춘 협회 홈페이지입니다. 별도 서버 없이 GitHub Pages로 바로 배포되는 정적 사이트입니다.

## 페이지

| 파일 | 메뉴 | 내용 |
| --- | --- | --- |
| `index.html` | 홈 | 솔루션이 결합해 로봇으로 변신하고 세계로 나아가는 히어로 애니메이션 |
| `about.html` | 협회 소개 | 설립 취지, 조직·임원, 연혁·2027 사업 일정, 경영 공시, 오시는 길 |
| `fullstack.html` | K-AI 풀스택 | 5계층 아키텍처, 산업별 패키지, 표준·인증 로드맵 |
| `lab.html` | 리빙랩 | 리빙랩 소개, 성과 아카이브, 테스트베드 |
| `lab-board.html` | 리빙랩 › 실증 과제 보드 | 산업·계층 필터, 단계별 과제 카드 |
| `lab-detail.html` | 리빙랩 › 과제 상세 | 트랙 02 제조 AI 풀스택, 계층 슬롯 참여 신청 |
| `lab-propose.html` | 리빙랩 › 과제 제안 | 3단계 입력과 보드 카드 미리보기 |
| `members.html` | 회원사 | 디렉토리, 검증 사례, 등급별 혜택, 가입 문의 |
| `member-detail.html` | 회원사 › 상세 | 미소정보기술 예시 |
| `global.html` | 글로벌 | 영문 패키지 쇼룸, 협력 분야, 영문 문의 |
| `insight.html` | 인사이트 | 간담회 기록, 정책 제안·백서, 뉴스레터 |
| `news.html` | 소식 | 분류별 소식, 행사 달력 |

## 폴더 구조

```
src/            페이지 원본 (*.dc.html — 디자인 시안과 같은 형식)
tools/build.py  원본 → 배포용 HTML 변환
tools/prerender.py  배포용 HTML에 본문을 미리 그려 넣기 (검색 노출용)
assets/         런타임(dc-lite.js), 공통 메뉴·푸터(components.js), 글꼴, 로고
*.html          배포되는 페이지 (자동 생성 — 직접 고치지 말고 src를 고친 뒤 다시 빌드)
```

## 내용 고치기

1. `src/` 안의 해당 페이지 파일을 고칩니다. 메뉴바는 `src/SiteNav.dc.html`, 푸터는 `src/SiteFooter.dc.html`입니다.
2. 다시 빌드합니다.
   ```bash
   pip install playwright && python -m playwright install chromium   # 처음 한 번
   python3 tools/build.py
   python3 tools/prerender.py
   ```
3. 커밋하고 `main` 브랜치에 올리면 GitHub Pages가 자동으로 반영합니다.

## 글꼴

- 제목·숫자·영문 라벨: **Paperlogy** (이주임, SIL OFL 1.1)
- 본문: **Pretendard** (길형진, SIL OFL 1.1)

Paperlogy는 사이트 안(`assets/fonts`)에 들어 있고, Pretendard는 공식 배포처(jsDelivr CDN)에서 불러옵니다.

## 배포 전 남은 일

- **문의·신청 폼:** 화면만 동작하고 실제로 전송되지는 않습니다. 이메일 전송 서비스(Formspree 등)나 구글 폼과 연결해야 합니다.
- **자료 확정 전 표시:** 성과 목표(KPI)는 `[목표값]`, 창립총회·설립허가는 "예정", 결산은 첫 회계연도 후 공개로 표시되어 있습니다.
- **로고:** 로고 파일이 없는 회원사는 이름 타일로 표시됩니다. 원본 로고를 받으면 `assets/img`에 넣고 해당 페이지 원본에서 연결합니다.
- **지도:** 오시는 길 지도는 일러스트입니다. 네이버·카카오 지도 링크로 바꿀 수 있습니다.

## 도메인 연결 (gaifa.or.kr · 카페24)

1. 카페24 도메인 관리의 DNS 설정에서 기존 `@`·`www` 레코드를 지우고 아래 레코드를 넣습니다.
   | 호스트 | 타입 | 값 |
   | --- | --- | --- |
   | `@` | A | `185.199.108.153` |
   | `@` | A | `185.199.109.153` |
   | `@` | A | `185.199.110.153` |
   | `@` | A | `185.199.111.153` |
   | `www` | CNAME | `foot2002.github.io` |
2. 저장소 Settings → Pages → Custom domain에 `gaifa.or.kr`을 넣고 저장한 뒤, 인증서가 발급되면 **Enforce HTTPS**를 켭니다.

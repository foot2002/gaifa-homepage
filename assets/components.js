/* 자동 생성 파일입니다. src/SiteNav.dc.html, src/SiteFooter.dc.html 을 고친 뒤 tools/build.py 를 다시 실행하세요. */

DC.register("SiteNav", "<nav class=\"{{navCls}}\" style=\"font-family:var(--f-body);color:#FFFFFF;background:{{bg}};display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:18px;box-sizing:border-box;word-break:keep-all\">\n<a href=\"index.html\" style=\"display:flex;align-items:center;gap:12px;color:#FFFFFF;text-decoration:none\">\n<img src=\"assets/img/gaifa-symbol.png\" alt=\"\" style=\"height:40px;width:auto\">\n<span style=\"display:flex;flex-direction:column;line-height:1.15\"><span class=\"gn-name\" style=\"font-weight:900;font-size:17px\">글로벌AI풀스택협회</span><span style=\"font-family:var(--f-display);font-size:13px;letter-spacing:.16em;color:#8FA2FF\">GAIFA</span></span>\n</a>\n<div class=\"gn-m gn-menu\" style=\"display:flex;flex-wrap:wrap;gap:26px;font-size:16px\">\n<sc-for list=\"{{items}}\" as=\"m\" hint-placeholder-count=\"7\"><a href=\"{{m.href}}\" style=\"color:{{m.color}};font-weight:{{m.weight}};text-decoration:none;padding-bottom:4px;border-bottom:2px solid {{m.line}}\">{{m.label}}</a></sc-for>\n</div>\n<div class=\"gn-end\" style=\"display:flex;align-items:center;gap:10px;margin-left:auto\">\n<a class=\"gn-login\" href=\"{{authHref}}\" title=\"{{authTitle}}\"><svg width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"8\" r=\"4\"></circle><path d=\"M4 21c1.6-4 4.5-6 8-6s6.4 2 8 6\"></path></svg><span class=\"gn-lt\">{{authLabel}}</span></a>\n<span class=\"lang\" role=\"group\" aria-label=\"언어\"><button type=\"button\" class=\"{{koCls}}\" onClick=\"{{setKo}}\">KO</button><button type=\"button\" class=\"{{enCls}}\" onClick=\"{{setEn}}\">EN</button></span>\n<button type=\"button\" class=\"gn-burger\" onClick=\"{{toggle}}\" aria-label=\"{{burgerLabel}}\" aria-expanded=\"{{expanded}}\">{{burgerIcon}}</button>\n<a class=\"gn-m\" href=\"lab-propose.html\" style=\"background:#FF8A1F;color:#1A0C00;font-weight:700;padding:11px 18px;border-radius:10px;text-decoration:none\">랩 제안하기</a>\n</div>\n</nav>", (function () {
class Component extends DCLogic {
  constructor(props) {
    super(props);
    this.state = { open: false };
    /* 로그인 상태가 바뀌면 오른쪽 위 ‘로그인 / OO 님’을 다시 그립니다 */
    const A = window.GAIFA_AUTH;
    if (A) {
      const sync = () => { this.setState({}); if (A.loggedIn()) A.profile().then(() => this.setState({})); };
      A.onChange(sync);
      if (A.loggedIn()) A.profile().then(() => this.setState({}));
    }
  }
  renderVals() {
    const open = this.state.open;
    const A = window.GAIFA_AUTH;
    const user = A && A.user();
    const prof = A && A.cachedProfile();
    const who = user ? ((prof && prof.name) || user.name || '') : '';
    const active = this.props.active ?? 'home';
    const M = [['about', '협회 소개', 'about.html'], ['fullstack', 'K-AI 풀스택', 'fullstack.html'], ['lab', '리빙랩', 'lab.html'], ['members', '회원사', 'members.html'], ['global', '글로벌', 'global.html'], ['insight', '인사이트', 'insight.html'], ['news', '소식', 'news.html']];
    return {
      navCls: open ? 'gn open' : 'gn',
      toggle: () => this.setState({ open: !open }),
      burgerLabel: open ? '메뉴 닫기' : '메뉴 열기',
      burgerIcon: open ? '✕' : '☰',
      expanded: open ? 'true' : 'false',
      bg: this.props.bg ?? '#070B24',
      padX: this.props.padX ?? 32,
      items: M.map((m) => ({ label: m[1], href: m[2], color: m[0] === active ? '#FFFFFF' : '#C9D0F5', weight: m[0] === active ? 700 : 500, line: m[0] === active ? '#FF8A1F' : 'transparent' })),
      koCls: (window.GAIFA && GAIFA.lang === 'en') ? '' : 'on',
      enCls: (window.GAIFA && GAIFA.lang === 'en') ? 'on' : '',
      setKo: () => { if (window.GAIFA) GAIFA.setLang('ko'); },
      setEn: () => { if (window.GAIFA) GAIFA.setLang('en'); },
      authHref: user ? 'account.html' : 'login.html',
      authLabel: user ? (who ? who + ' 님' : '내 계정') : '로그인',
      authTitle: user ? '내 계정' : '로그인 · 회원가입'
    };
  }
}
return Component;
})());

DC.register("SiteFooter", "<footer style=\"font-family:var(--f-body);background:#050819;color:#9AA3CC;padding:56px 48px 40px;font-size:15px;box-sizing:border-box;word-break:keep-all\">\n<div style=\"max-width:1184px;margin:0 auto;display:flex;flex-wrap:wrap;justify-content:space-between;gap:32px\">\n<div style=\"display:flex;flex-direction:column;gap:10px;max-width:520px\">\n<div style=\"display:flex;align-items:center;gap:12px;color:#FFFFFF\"><img src=\"assets/img/gaifa-symbol.png\" alt=\"\" style=\"height:36px;width:auto\"><span style=\"font-weight:900;font-size:16px\">사단법인 글로벌AI풀스택협회</span></div>\n<div>Global AI Fullstack Association · GAIFA</div>\n<div>경기도 과천시 과천대로12길 117 G동 1402호 (문원동, 과천펜타원)</div>\n<div>사무국 kimin@misoinfo.co.kr</div>\n</div>\n<div style=\"display:grid;grid-template-columns:repeat(3,minmax(0,auto));gap:10px 40px;align-content:flex-start\">\n<a href=\"about.html\" style=\"color:#C9D0F5;text-decoration:none\">협회 소개</a><a href=\"lab.html\" style=\"color:#C9D0F5;text-decoration:none\">리빙랩</a><a href=\"insight.html\" style=\"color:#C9D0F5;text-decoration:none\">인사이트</a>\n<a href=\"fullstack.html\" style=\"color:#C9D0F5;text-decoration:none\">K-AI 풀스택</a><a href=\"members.html\" style=\"color:#C9D0F5;text-decoration:none\">회원사</a><a href=\"news.html\" style=\"color:#C9D0F5;text-decoration:none\">소식</a>\n<a href=\"about.html\" style=\"color:#C9D0F5;text-decoration:none\">공개 자료</a><a href=\"global.html\" style=\"color:#C9D0F5;text-decoration:none\">Global</a><a href=\"privacy.html\" style=\"color:#C9D0F5;text-decoration:none\">개인정보처리방침</a>\n</div>\n</div>\n<div style=\"max-width:1184px;margin:36px auto 0;font-size:14px;color:#6B7393\">© 2026 Global AI Fullstack Association</div>\n</footer>", (function () {
class Component extends DCLogic {
  renderVals() { return {}; }
}
return Component;
})());

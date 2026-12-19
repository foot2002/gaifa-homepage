/* 영문 전환. 원본 문구는 한국어이고, EN일 때만 화면에 그린 뒤 같은 문장을 영어로 바꿉니다. */
(function () {
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

  function dict() { return window.GAIFA_DICT || {}; }

  function translateCore(core) {
    var D = dict();
    if (Object.prototype.hasOwnProperty.call(D, core)) return D[core];
    var P = window.GAIFA_PATTERNS || [];
    for (var pi = 0; pi < P.length; pi++) { var pm = P[pi][0].exec(core); if (pm) return P[pi][1](pm, D); }
    var month = /^(\d{4})년\s*(\d{1,2})월$/.exec(core);
    if (month) return MONTHS[Number(month[2]) - 1] + ' ' + month[1];
    var layerOpen = /^계층 (\d+)개 모집 중$/.exec(core);
    if (layerOpen) return layerOpen[1] + (layerOpen[1] === '1' ? ' layer open' : ' layers open');
    var openSlots = /^(\d+)개 모집 중$/.exec(core);
    if (openSlots) return openSlots[1] + ' open';
    var firms = /^(\d+)곳$/.exec(core);
    if (firms) return firms[1] + (firms[1] === '1' ? ' firm' : ' firms');
    var slot = /^([A-Z]{1,3}\d?)\s*슬롯 참여 신청$/.exec(core);
    if (slot) return 'Apply for the ' + slot[1] + ' slot';
    var sent = /^([A-Z]{1,3}\d?)\s*참여 신청을 보냈습니다$/.exec(core);
    if (sent) return 'Application sent for ' + sent[1];
    var seps = [' · ', ' → ', ' › '];
    for (var s = 0; s < seps.length; s++) {
      var sep = seps[s];
      if (core.indexOf(sep) < 0) continue;
      var parts = core.split(sep);
      var ok = true;
      var out = [];
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        if (!p) { out.push(p); continue; }
        if (Object.prototype.hasOwnProperty.call(D, p)) out.push(D[p]);
        else if (!/[가-힣]/.test(p)) out.push(p);
        else { ok = false; break; }
      }
      if (ok) return out.join(sep === ' › ' ? ' › ' : sep === ' → ' ? ' → ' : ' · ');
    }
    return null;
  }

  function translateText(value) {
    if (value == null) return value;
    var lead = (value.match(/^\s*/) || [''])[0];
    var trail = (value.match(/\s*$/) || [''])[0];
    var core = value.trim();
    if (!core || !/[가-힣]/.test(core)) return value;
    var next = translateCore(core);
    if (next == null) return value;
    return lead + next + trail;
  }

  function apply(root) {
    if (!root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var nodes = [];
    var n;
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function (node) {
      var parent = node.parentNode;
      if (!parent) return;
      var tag = parent.localName;
      if (tag === 'script' || tag === 'style' || tag === 'textarea') return;
      var next = translateText(node.data);
      if (next !== node.data) node.data = next;
    });
    root.querySelectorAll('[placeholder],[aria-label],[alt],[title]').forEach(function (el) {
      ['placeholder', 'aria-label', 'alt', 'title'].forEach(function (attr) {
        if (!el.hasAttribute(attr)) return;
        var next = translateText(el.getAttribute(attr));
        if (next !== el.getAttribute(attr)) el.setAttribute(attr, next);
      });
    });
  }

  function translateChrome() {
    var root = document.documentElement;
    if (!root.dataset.koTitle) root.dataset.koTitle = document.title;
    var base = root.dataset.koTitle;
    if (GAIFA.lang !== 'en') {
      document.title = base;
      root.lang = 'ko';
      return;
    }
    root.lang = 'en';
    document.title = base.split(' | ').map(function (part) {
      var next = translateCore(part);
      return next == null ? part : next;
    }).join(' | ');
  }

  var saved = 'ko';
  try { saved = localStorage.getItem('gaifa-lang') || 'ko'; } catch (e) {}

  window.GAIFA = {
    lang: saved === 'en' ? 'en' : 'ko',
    renders: [],
    watch: function (fn) { this.renders.push(fn); },
    setLang: function (lang) {
      this.lang = lang === 'en' ? 'en' : 'ko';
      try { localStorage.setItem('gaifa-lang', this.lang); } catch (e) {}
      this.renders.forEach(function (fn) { fn(); });
    },
    apply: apply,
    translateChrome: translateChrome
  };
})();

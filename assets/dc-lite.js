/*!
 * dc-lite — GAIFA 홈페이지용 경량 템플릿 런타임
 * 지원: {{ 값 }} 치환, <sc-for list as>, <sc-if value>, <dc-import name ...props>,
 *       onClick / onChange 이벤트, DCLogic(state · setState · props · renderVals)
 * 다시 그릴 때는 기존 DOM을 제자리에서 고쳐 쓰므로(morph) 진행 중인 CSS 애니메이션이 끊기지 않습니다.
 */
(function () {
  'use strict';

  var HOLE = /\{\{\s*([^}]*?)\s*\}\}/g;
  var ONLY_HOLE = /^\s*\{\{\s*([^}]*?)\s*\}\}\s*$/;
  var registry = {};

  function DCLogic(props) {
    this.props = props || {};
    this.state = {};
  }
  DCLogic.prototype.setState = function (patch) {
    var next = typeof patch === 'function' ? patch(this.state, this.props) : patch;
    this.state = Object.assign({}, this.state, next);
    if (this.__schedule) this.__schedule();
  };
  DCLogic.prototype.renderVals = function () { return {}; };

  function literal(expr) {
    if (/^-?\d+(\.\d+)?$/.test(expr)) return { v: Number(expr) };
    if (expr === 'true') return { v: true };
    if (expr === 'false') return { v: false };
    if (expr === 'null') return { v: null };
    var m = /^(['"])(.*)\1$/.exec(expr);
    if (m) return { v: m[2] };
    return null;
  }

  function lookup(scope, expr) {
    var lit = literal(expr);
    if (lit) return lit.v;
    var parts = expr.split('.');
    var cur = scope;
    for (var i = 0; i < parts.length; i++) {
      if (cur == null) return undefined;
      cur = cur[parts[i]];
    }
    if (cur === undefined && window.DC_DEBUG) console.warn('[dc-lite] 값 없음:', expr);
    return cur;
  }

  function str(v) { return v == null || v === false ? (v === false ? 'false' : '') : String(v); }

  function interp(text, scope) {
    return text.replace(HOLE, function (_, e) { return str(lookup(scope, e)); });
  }

  function raw(text, scope) {
    var m = ONLY_HOLE.exec(text);
    return m ? lookup(scope, m[1]) : interp(text, scope);
  }

  function camel(name) {
    return name.replace(/-([a-z])/g, function (_, c) { return c.toUpperCase(); });
  }

  function eventName(el, attr) {
    var t = attr.slice(2).toLowerCase();
    if (t === 'change') {
      var tag = el.localName;
      if (tag === 'textarea' || (tag === 'input' && !/^(checkbox|radio|file)$/i.test(el.getAttribute('type') || ''))) return 'input';
    }
    return t;
  }

  /* 템플릿 노드를 scope 기준으로 실제 노드로 바꿔 out(fragment/element)에 붙입니다 */
  function renderChildren(tplParent, scope, out, ctx) {
    var kids = tplParent.childNodes;
    for (var i = 0; i < kids.length; i++) renderNode(kids[i], scope, out, ctx);
  }

  function renderNode(node, scope, out, ctx) {
    if (node.nodeType === 3) {
      out.appendChild(document.createTextNode(node.data.indexOf('{{') < 0 ? node.data : interp(node.data, scope)));
      return;
    }
    if (node.nodeType !== 1) return;
    var tag = node.localName;

    if (tag === 'sc-for') {
      var list = raw(node.getAttribute('list') || '', scope) || [];
      var as = node.getAttribute('as') || 'item';
      for (var i = 0; i < list.length; i++) {
        var s = Object.create(scope);
        s[as] = list[i];
        s[as + 'Index'] = i;
        renderChildren(node, s, out, ctx);
      }
      return;
    }
    if (tag === 'sc-if') {
      if (raw(node.getAttribute('value') || '', scope)) renderChildren(node, scope, out, ctx);
      return;
    }
    if (tag === 'helmet') return;
    if (tag === 'dc-import') {
      var name = node.getAttribute('name');
      var props = {};
      for (var a = 0; a < node.attributes.length; a++) {
        var at = node.attributes[a];
        if (at.name === 'name' || at.name.indexOf('hint-') === 0) continue;
        props[camel(at.name)] = raw(at.value, scope);
      }
      var wrap = document.createElement('div');
      wrap.className = 'dc-import';
      wrap.setAttribute('data-name', name);
      var key = (ctx.path || '') + '/' + name + '#' + (ctx.count[name] = (ctx.count[name] || 0) + 1);
      renderComponent(name, props, wrap, ctx, key);
      out.appendChild(wrap);
      return;
    }

    var el = node.namespaceURI && node.namespaceURI !== 'http://www.w3.org/1999/xhtml'
      ? document.createElementNS(node.namespaceURI, node.tagName)
      : document.createElement(tag);
    for (var j = 0; j < node.attributes.length; j++) {
      var attr = node.attributes[j];
      var an = attr.name;
      if (an.indexOf('hint-') === 0) continue;
      if (/^on[a-z]+$/i.test(an) && attr.value.indexOf('{{') >= 0) {
        var fn = raw(attr.value, scope);
        if (typeof fn === 'function') {
          (el.__dcOn || (el.__dcOn = {}))[eventName(node, an)] = fn;
        }
        continue;
      }
      var val = attr.value.indexOf('{{') < 0 ? attr.value : interp(attr.value, scope);
      if (attr.namespaceURI) el.setAttributeNS(attr.namespaceURI, an, val);
      else el.setAttribute(an, val);
    }
    renderChildren(tag === 'template' ? node.content : node, scope, el, ctx);
    out.appendChild(el);
  }

  var instances = {};

  function renderComponent(name, props, out, ctx, key) {
    var def = registry[name];
    if (!def) { console.error('[dc-lite] 등록되지 않은 컴포넌트:', name); return; }
    var inst = instances[key];
    if (!inst) {
      inst = instances[key] = new def.Logic(props);
      inst.__schedule = ctx.schedule;
    }
    inst.props = props;
    var vals = inst.renderVals() || {};
    renderChildren(def.template, vals, out, { path: key, count: {}, schedule: ctx.schedule });
  }

  /* ---------- 제자리 갱신(morph) ---------- */
  function attrKey(el) {
    var s = '';
    for (var i = 0; i < el.attributes.length; i++) s += el.attributes[i].name + '=' + el.attributes[i].value + '\u0001';
    return s;
  }
  function same(a, b) {
    if (a.nodeType !== b.nodeType) return false;
    if (a.nodeType !== 1) return true;
    if (a.namespaceURI !== b.namespaceURI || a.localName !== b.localName) return false;
    /* 입력칸은 사용자가 입력한 값을 속성 밖에 들고 있으므로, 다른 입력칸으로 재사용하지 않습니다 */
    var t = a.localName;
    if (t === 'input' || t === 'textarea' || t === 'select') return attrKey(a) === attrKey(b);
    return true;
  }
  function patchAttrs(a, b) {
    var i, at;
    for (i = a.attributes.length - 1; i >= 0; i--) {
      at = a.attributes[i];
      if (!b.hasAttribute(at.name)) a.removeAttribute(at.name);
    }
    for (i = 0; i < b.attributes.length; i++) {
      at = b.attributes[i];
      if (a.getAttribute(at.name) !== at.value) {
        if (at.namespaceURI) a.setAttributeNS(at.namespaceURI, at.name, at.value);
        else a.setAttribute(at.name, at.value);
      }
    }
  }
  function morphChildren(from, to) {
    var next = Array.prototype.slice.call(to.childNodes);
    for (var i = 0; i < next.length; i++) {
      var nb = next[i];
      var na = from.childNodes[i];
      if (!na) { from.appendChild(nb); continue; }
      if (!same(na, nb)) { from.replaceChild(nb, na); continue; }
      if (na.nodeType === 1) {
        patchAttrs(na, nb);
        na.__dcOn = nb.__dcOn;
        morphChildren(na, nb);
      } else if (na.data !== nb.data) {
        na.data = nb.data;
      }
    }
    while (from.childNodes.length > next.length) from.removeChild(from.lastChild);
  }

  /* ---------- 이벤트 위임 ---------- */
  function delegate(root) {
    ['click', 'input', 'change'].forEach(function (type) {
      root.addEventListener(type, function (e) {
        var n = e.target;
        while (n && n !== root.parentNode) {
          if (n.__dcOn && n.__dcOn[type]) { n.__dcOn[type].call(null, e); return; }
          n = n.parentNode;
        }
      });
    });
  }

  function templateFrom(source) {
    var t = document.createElement('template');
    t.innerHTML = source;
    return t.content;
  }

  window.DCLogic = DCLogic;
  window.DC = {
    register: function (name, template, Logic) {
      registry[name] = {
        template: typeof template === 'string' ? templateFrom(template) : template,
        Logic: Logic || DCLogic
      };
    },
    mount: function (name, root, props) {
      var pending = false;
      function render() {
        pending = false;
        var frag = document.createDocumentFragment();
        renderComponent(name, props || {}, frag, { path: '', count: {}, schedule: schedule }, '/' + name);
        morphChildren(root, frag);
        if (window.GAIFA && GAIFA.lang === 'en' && GAIFA.apply) GAIFA.apply(root);
        if (window.GAIFA && GAIFA.translateChrome) GAIFA.translateChrome();
        armMotion(root);
        armSubnav(root);
      }
      function schedule() {
        if (pending) return;
        pending = true;
        Promise.resolve().then(render);
      }
      delegate(root);
      render();
      root.setAttribute('data-dc-ready', '');
      document.documentElement.classList.add('dc-ready');
      if (window.GAIFA && GAIFA.watch) GAIFA.watch(render);
      return { render: render };
    }
  };

  /* 스크롤에 맞춰 섹션이 올라오게. 메뉴를 품은 첫 화면은 내용만 움직여 고정 메뉴가 따라가지 않게 합니다. */
  var revealIO = null;
  var revealed = new WeakSet();
  function ensureRevealIO() {
    if (revealIO) return revealIO;
    revealIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        en.target.classList.add('in');
        revealed.add(en.target);
        revealIO.unobserve(en.target);
      });
    }, { threshold: 0.01, rootMargin: '0px 0px -24px 0px' });
    return revealIO;
  }
  function markReveal(el, delay) {
    if (!el || el.nodeType !== 1) return;
    if (el.classList.contains('dots')) return;
    var rect = el.getBoundingClientRect();
    if (rect.height < 8) return;
    el.classList.add('rv');
    var seen = rect.top < window.innerHeight - 24 && rect.bottom > 48;
    if (revealed.has(el)) {
      el.classList.add('in', 'done');
      el.style.opacity = '1';
      el.style.transform = 'none';
      el.style.filter = 'none';
      el.style.animation = 'none';
      return;
    }
    if (seen) {
      el.style.animationDelay = (delay || 0) + 's';
      el.classList.add('in');
      revealed.add(el);
    } else {
      el.style.animationDelay = '';
      el.classList.remove('in');
      ensureRevealIO().observe(el);
    }
  }
  function armMotion(root) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var delay = 0;
    root.querySelectorAll('section, footer').forEach(function (section) {
      if (section.querySelector('[data-name="SiteNav"]')) {
        var wrap = section.querySelector('.wrap') || section;
        Array.prototype.forEach.call(wrap.children, function (child) {
          if (child.getAttribute && child.getAttribute('data-name') === 'SiteNav') return;
          markReveal(child, delay);
          delay += 0.08;
        });
        return;
      }
      markReveal(section, 0);
    });
  }
  function armSubnav(root) {
    var links = Array.prototype.filter.call(root.querySelectorAll('.subnav a.tab[href^="#"]'), function (a) {
      var id = a.getAttribute('href').slice(1);
      return id && document.getElementById(id);
    });
    if (links.length < 2) return;
    function update() {
      var fresh = Array.prototype.filter.call(document.querySelectorAll('.subnav a.tab[href^="#"]'), function (a) {
        var id = a.getAttribute('href').slice(1);
        return id && document.getElementById(id);
      });
      if (fresh.length < 2) return;
      var y = window.scrollY + 160;
      var current = fresh[0];
      fresh.forEach(function (a) {
        var el = document.getElementById(a.getAttribute('href').slice(1));
        if (el && el.offsetTop <= y) current = a;
      });
      fresh.forEach(function (a) { a.classList.toggle('on', a === current); });
    }
    if (!window.__gaifaSubnav) {
      window.__gaifaSubnav = true;
      window.addEventListener('scroll', update, { passive: true });
    }
    update();
  }
})();

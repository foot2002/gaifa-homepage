/* GAIFA 접수·보드 데이터 연결 (Supabase REST)
 * 방문자 화면은 가벼운 fetch만 씁니다. 관리자 화면(admin.html)은 로그인 때문에 supabase-js를 씁니다.
 * 사이트 회원이 로그인해 있으면(assets/gaifa-auth.js) 읽기·접수에 로그인 토큰을 함께 보냅니다.
 */
(function () {
  'use strict';
  var C = window.GAIFA_SUPABASE || {};
  var EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

  function ready() { return !!(C.url && C.key); }
  function base() { return String(C.url).replace(/\/+$/, '') + '/rest/v1/'; }
  function headers(extra, token) {
    var h = { apikey: C.key, 'Content-Type': 'application/json' };
    if (token) h.Authorization = 'Bearer ' + token; /* 로그인한 회원 */
    else if (/^eyJ/.test(C.key)) h.Authorization = 'Bearer ' + C.key; /* 예전 형식(anon JWT) 키 */
    for (var k in (extra || {})) h[k] = extra[k];
    return h;
  }
  /* 로그인해 있으면 토큰, 아니면 null */
  function userToken() {
    var A = window.GAIFA_AUTH;
    return (A && A.loggedIn()) ? A.token() : Promise.resolve(null);
  }
  function clean(v) {
    if (v == null) return null;
    v = String(v).trim();
    return v === '' ? null : v;
  }

  /* 폼 영역 안의 name 붙은 입력칸을 모읍니다. 같은 이름 체크박스는 배열, data-bool 체크박스는 참/거짓 */
  function collect(root) {
    var out = {};
    if (!root) return out;
    root.querySelectorAll('input[name],textarea[name],select[name]').forEach(function (el) {
      var n = el.name;
      if (el.type === 'checkbox') {
        if (el.hasAttribute('data-bool')) out[n] = el.checked;
        else { out[n] = out[n] || []; if (el.checked) out[n].push(el.value); }
      } else if (el.type === 'radio') {
        if (el.checked) out[n] = el.value;
      } else {
        out[n] = el.value.trim();
      }
    });
    return out;
  }

  function lang() { return (window.GAIFA && window.GAIFA.lang === 'en') ? 'en' : 'ko'; }

  function submit(kind, f) {
    if (!ready()) return Promise.reject(new Error('NOT_CONFIGURED'));
    if (f.website) return Promise.resolve({ ok: true }); /* 스팸 봇이 채우는 숨은 칸 */
    var row = {
      kind: kind,
      email: clean(f.email),
      org: clean(f.org),
      name: clean(f.name),
      phone: clean(f.phone),
      title: clean(f.title),
      project_id: f.project_id || null,
      data: f.data || {},
      consent: f.consent === true,
      lang: lang(),
      page: (location.pathname.split('/').pop() || 'index.html') + location.search
    };
    return userToken().then(function (t) {
      return fetch(base() + 'submissions', {
        method: 'POST',
        headers: headers({ Prefer: 'return=minimal' }, t),
        body: JSON.stringify(row)
      });
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error('HTTP ' + r.status + ' ' + t.slice(0, 200)); });
      return { ok: true };
    });
  }

  /* ---------- 랩 ----------
     누구나: lab_list() — 이름·단계·산업 분류만 (locked: true)
     상세를 볼 수 있는 로그인 계정(회원사·허용된 계정·관리자): 표에서 상세까지 (locked: false) */
  function rpc(name, args) {
    if (!ready()) return Promise.reject(new Error('NOT_CONFIGURED'));
    return userToken().then(function (t) {
      return fetch(base() + 'rpc/' + name, { method: 'POST', headers: headers({}, t), body: JSON.stringify(args || {}) });
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (x) { throw new Error('HTTP ' + r.status + ' ' + x.slice(0, 200)); });
      return r.json();
    });
  }
  function locked(r) { return !r || r.locked === true || (r.locked == null && !('team' in r)); }
  function mergeLabs(pub, full) {
    var byId = {};
    (full || []).forEach(function (x) { if (x.published) byId[x.id] = x; });
    return (pub || []).map(function (x) {
      return byId[x.id] ? Object.assign({}, byId[x.id], { locked: false }) : Object.assign({}, x, { locked: true });
    });
  }
  function detailRows(filter) {
    var A = window.GAIFA_AUTH;
    if (!A || !A.loggedIn()) return Promise.resolve([]);
    return read('lab_projects?select=*' + (filter || '') + '&order=sort_order.asc,updated_at.desc').catch(function () { return []; });
  }
  function projects() {
    return Promise.all([rpc('lab_list'), detailRows('')]).then(function (r) { return mergeLabs(r[0], r[1]); });
  }

  function projectByKey(key) {
    if (!key) return Promise.resolve(null);
    var uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key);
    var q = uuid ? '&id=eq.' : '&slug=eq.';
    return Promise.all([rpc('lab_list'), detailRows(q + encodeURIComponent(key))]).then(function (r) {
      var pub = (r[0] || []).filter(function (x) { return x.slug === key || x.id === key; });
      return mergeLabs(pub, r[1])[0] || null;
    });
  }

  function project(id) {
    return projectByKey(id);
  }

  function cases() {
    return read('cases?select=*&order=sort_order.asc');
  }

  function read(path) {
    if (!ready()) return Promise.reject(new Error('NOT_CONFIGURED'));
    return userToken().then(function (t) {
      return fetch(base() + path, { headers: headers({}, t) });
    }).then(function (r) {
      if (!r.ok) return r.text().then(function (t) { throw new Error('HTTP ' + r.status + ' ' + t.slice(0, 200)); });
      return r.json();
    });
  }

  function members() {
    return read('members?select=id,name,name_en,short_name,member_type,relation,grade,layers,summary,logo_url,website,sort_order&order=sort_order.asc,name.asc');
  }

  function member(id) {
    if (!id) return Promise.resolve(null);
    return read('members?select=*&id=eq.' + encodeURIComponent(id)).then(function (rows) {
      return rows[0] || null;
    });
  }

  function casesFor(memberId) {
    if (!memberId) return Promise.resolve([]);
    return read('cases?select=*&member_id=eq.' + encodeURIComponent(memberId) + '&order=sort_order.asc');
  }

  function tagOf(m) {
    if (!m) return '';
    if (m.relation === 'member') {
      var grade = m.grade || '';
      if (m.member_type === 'individual') return grade ? grade + ' · 개인' : '개인';
      return grade;
    }
    if (m.relation === 'prospect') return '참여 예정';
    if (m.relation === 'partner') return '협력기업';
    return m.grade || '';
  }

  function officers() {
    return read('officers?select=id,role,name,org,prev,sort_order&order=sort_order.asc,name.asc');
  }

  function posts() {
    return read('posts?select=id,category,title,summary,cover_url,event_start,event_end,location,date_label,pinned,published_at,attachments,attachment_url,attachment_name&order=pinned.desc,published_at.desc');
  }

  function post(id) {
    if (!id) return Promise.resolve(null);
    return read('posts?select=*&id=eq.' + encodeURIComponent(id)).then(function (rows) {
      return rows[0] || null;
    });
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function ymdDot(iso) {
    var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[1] + '.' + m[2] + '.' + m[3] : '';
  }

  function publishedDot(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return ymdDot(iso);
    var k = new Date(d.getTime() + 9 * 60 * 60 * 1000);
    return k.getUTCFullYear() + '.' + pad2(k.getUTCMonth() + 1) + '.' + pad2(k.getUTCDate());
  }

  function dateOf(p) {
    if (!p) return '';
    if (p.date_label) return p.date_label;
    if (p.category === '행사' && p.event_start) {
      var start = ymdDot(p.event_start);
      if (p.event_end && p.event_end !== p.event_start) {
        var end = ymdDot(p.event_end);
        return start + ' – ' + (end ? end.slice(5) : '');
      }
      return start;
    }
    return publishedDot(p.published_at);
  }

  function snapshot(key) {
    return (window.GAIFA_SNAPSHOT && window.GAIFA_SNAPSHOT[key]) || null;
  }

  /* 공통 검사: 빈 필수칸 이름 목록을 돌려줍니다 */
  function missing(f, required) {
    var out = [];
    required.forEach(function (k) {
      if (k === 'email') { if (!EMAIL.test(f.email || '')) out.push(k); }
      else if (k === 'consent') { if (f.consent !== true) out.push(k); }
      else if (!clean(f[k])) out.push(k);
    });
    return out;
  }

  window.GAIFA_API = {
    ready: ready, submit: submit, projects: projects, project: project, projectByKey: projectByKey, locked: locked, rpc: rpc,
    read: read, members: members, member: member, cases: cases, casesFor: casesFor,
    officers: officers, posts: posts, post: post, dateOf: dateOf,
    tagOf: tagOf, snapshot: snapshot,
    collect: collect, missing: missing,
    contact: C.contact || 'kimin@misoinfo.co.kr',
    /* 오류 종류에 맞는 안내 문구(한국어 원문 — 영문 전환은 사전이 처리) */
    errorText: function (err) {
      return err && err.message === 'NOT_CONFIGURED'
        ? '온라인 접수 연결 전입니다. 아래 사무국 이메일로 보내 주세요.'
        : '전송하지 못했습니다. 잠시 뒤 다시 시도하거나 아래 사무국 이메일로 보내 주세요.';
    }
  };
})();

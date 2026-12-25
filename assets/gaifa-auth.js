/* GAIFA 사이트 회원 로그인 (Supabase Auth REST)
 * 방문자 화면은 무거운 라이브러리 없이 fetch만 씁니다.
 * 로그인 정보는 이 브라우저의 localStorage('gaifa-site-auth')에만 저장됩니다.
 *   GAIFA_AUTH.signIn(email, pw) · signUp({...}) · signOut() · recover(email) · updatePassword(pw)
 *   GAIFA_AUTH.user() · token() · profile() · onChange(fn) · access()
 */
(function () {
  'use strict';
  var C = window.GAIFA_SUPABASE || {};
  var KEY = 'gaifa-site-auth';
  var listeners = [];
  var session = null;
  var profileCache = null;   /* my_profile() 결과 */
  var profileReq = null;
  var refreshing = null;

  function ready() { return !!(C.url && C.key); }
  function base() { return String(C.url).replace(/\/+$/, ''); }
  function now() { return Math.floor(Date.now() / 1000); }

  function load() {
    try { session = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { session = null; }
    if (session && !session.access_token) session = null;
  }
  function save(s) {
    session = s;
    try {
      if (s) localStorage.setItem(KEY, JSON.stringify(s));
      else localStorage.removeItem(KEY);
    } catch (e) {}
  }
  function emit() { listeners.forEach(function (fn) { try { fn(); } catch (e) {} }); }

  function fromResponse(j) {
    if (!j || !j.access_token) return null;
    return {
      access_token: j.access_token,
      refresh_token: j.refresh_token,
      expires_at: j.expires_at || (now() + (j.expires_in || 3600)),
      user: j.user ? { id: j.user.id, email: j.user.email, name: (j.user.user_metadata || {}).name || '' } : null
    };
  }

  function call(path, opts) {
    opts = opts || {};
    var h = { apikey: C.key, 'Content-Type': 'application/json' };
    if (opts.token) h.Authorization = 'Bearer ' + opts.token;
    return fetch(base() + path, { method: opts.method || 'POST', headers: h, body: opts.body ? JSON.stringify(opts.body) : undefined })
      .then(function (r) {
        return r.text().then(function (t) {
          var j = null;
          try { j = t ? JSON.parse(t) : null; } catch (e) {}
          if (!r.ok) {
            var err = new Error((j && (j.error_description || j.msg || j.message || j.error)) || ('HTTP ' + r.status));
            err.status = r.status;
            err.code = (j && (j.error_code || j.code || j.error)) || '';
            throw err;
          }
          return j;
        });
      });
  }

  /* 만료 1분 전이면 새 토큰을 받아 둡니다. 실패하면 로그아웃 상태로 */
  function token() {
    if (!session) return Promise.resolve(null);
    if (session.expires_at - 60 > now()) return Promise.resolve(session.access_token);
    if (refreshing) return refreshing;
    refreshing = call('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: session.refresh_token } })
      .then(function (j) { var s = fromResponse(j); s.user = s.user || session.user; save(s); return s.access_token; })
      .catch(function () { save(null); profileCache = null; emit(); return null; })
      .then(function (t) { refreshing = null; return t; });
    return refreshing;
  }

  function signIn(email, password) {
    if (!ready()) return Promise.reject(new Error('NOT_CONFIGURED'));
    return call('/auth/v1/token?grant_type=password', { body: { email: String(email || '').trim(), password: password } })
      .then(function (j) { save(fromResponse(j)); profileCache = null; emit(); return session.user; });
  }

  /* f: {email, password, name, phone, org_name, member_id, consent} */
  function signUp(f) {
    if (!ready()) return Promise.reject(new Error('NOT_CONFIGURED'));
    var data = { site_signup: 'true', name: f.name || '', phone: f.phone || '', org_name: f.org_name || '', member_id: f.member_id || '', consent: f.consent ? 'true' : 'false' };
    var redirect = location.origin + location.pathname.replace(/[^/]*$/, '') + 'login.html';
    return call('/auth/v1/signup?redirect_to=' + encodeURIComponent(redirect), { body: { email: String(f.email || '').trim(), password: f.password, data: data } })
      .then(function (j) {
        var s = fromResponse(j);
        if (s) { save(s); profileCache = null; emit(); return { session: true }; }
        return { session: false, confirm: true }; /* 메일 확인을 켠 경우: 메일의 링크를 눌러야 로그인 가능 */
      });
  }

  function signOut() {
    var t = session && session.access_token;
    save(null); profileCache = null; emit();
    if (t) call('/auth/v1/logout', { token: t }).catch(function () {});
    return Promise.resolve();
  }

  function recover(email) {
    var redirect = location.origin + location.pathname.replace(/[^/]*$/, '') + 'login.html';
    return call('/auth/v1/recover?redirect_to=' + encodeURIComponent(redirect), { body: { email: String(email || '').trim() } });
  }

  function updatePassword(password) {
    return token().then(function (t) {
      if (!t) throw new Error('로그인이 필요합니다');
      return call('/auth/v1/user', { method: 'PUT', token: t, body: { password: password } });
    });
  }

  /* 비밀번호 재설정 메일의 링크로 들어오면 주소 #뒤에 토큰이 붙어 옵니다 */
  function takeHash() {
    var h = location.hash.replace(/^#/, '');
    if (!/access_token=/.test(h)) return null;
    var q = {};
    h.split('&').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) q[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' ')); });
    save({ access_token: q.access_token, refresh_token: q.refresh_token, expires_at: Number(q.expires_at) || (now() + Number(q.expires_in || 3600)), user: null });
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    profileCache = null;
    return q.type || 'signin';
  }

  function hashError() {
    var h = location.hash.replace(/^#/, '');
    if (!/error=/.test(h)) return '';
    var m = /error_description=([^&]*)/.exec(h);
    return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : '링크가 만료되었거나 올바르지 않습니다';
  }

  function profile(force) {
    if (!session) return Promise.resolve(null);
    if (profileCache && !force) return Promise.resolve(profileCache);
    if (profileReq && !force) return profileReq;
    profileReq = token().then(function (t) {
      if (!t) return null;
      return fetch(base() + '/rest/v1/rpc/my_profile', { method: 'POST', headers: { apikey: C.key, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: '{}' })
        .then(function (r) { if (r.status === 401) { save(null); emit(); return null; } return r.ok ? r.json() : null; });
    }).then(function (p) {
      profileCache = p || null;
      if (p && session && session.user && p.name) session.user.name = p.name;
      profileReq = null;
      return profileCache;
    }).catch(function () { profileReq = null; return null; });
    return profileReq;
  }

  /* 화면에서 쓰기 쉬운 접근 상태 한 줄: guest · pending · rejected · suspended · approved · member · admin */
  function access(p) {
    if (!session) return 'guest';
    if (!p) return 'pending';
    if (p.is_admin) return 'admin';
    if (p.is_member) return 'member';
    return p.status || 'pending';
  }

  load();
  window.addEventListener('storage', function (e) { if (e.key === KEY) { load(); profileCache = null; emit(); } });

  window.GAIFA_AUTH = {
    ready: ready,
    user: function () { return session ? session.user : null; },
    loggedIn: function () { return !!session; },
    token: token,
    signIn: signIn,
    signUp: signUp,
    signOut: signOut,
    recover: recover,
    updatePassword: updatePassword,
    takeHash: takeHash,
    hashError: hashError,
    profile: profile,
    cachedProfile: function () { return profileCache; },
    access: access,
    onChange: function (fn) { listeners.push(fn); },
    /* Supabase 오류를 한국어 안내로 (영문 전환은 사전이 처리) */
    errorText: function (err) {
      var m = String((err && (err.code || err.message)) || '');
      if (err && err.message === 'NOT_CONFIGURED') return '온라인 연결 전입니다. 사무국 이메일로 문의해 주세요.';
      if (/invalid_grant|Invalid login credentials|invalid_credentials/i.test(m) || /Invalid login credentials/i.test(err && err.message)) return '이메일 또는 비밀번호가 맞지 않습니다.';
      if (/email_not_confirmed|Email not confirmed/i.test(m + (err && err.message))) return '가입 확인 메일의 링크를 먼저 눌러 주세요.';
      if (/user_already_exists|already registered/i.test(m + (err && err.message))) return '이미 가입된 이메일입니다. 로그인하거나 비밀번호 찾기를 이용해 주세요.';
      if (/weak_password|at least/i.test(m + (err && err.message))) return '비밀번호는 8자 이상으로 정해 주세요.';
      if (/signup_disabled|Signups not allowed/i.test(m + (err && err.message))) return '지금은 회원가입을 받지 않고 있습니다. 사무국에 문의해 주세요.';
      if (/over_email_send_rate_limit|rate limit|429/i.test(m + (err && err.message) + (err && err.status))) return '요청이 많아 잠시 막혔습니다. 몇 분 뒤 다시 시도해 주세요.';
      if (/smtp|sending|email/i.test(m + (err && err.message))) return '메일을 보내지 못했습니다. 사무국 이메일로 문의해 주세요.';
      return '처리하지 못했습니다. 잠시 뒤 다시 시도하거나 사무국 이메일로 문의해 주세요.';
    }
  };
})();

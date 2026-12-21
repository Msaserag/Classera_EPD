/* PS Training HUB front end. No build step. Talks to the Apps Script JSON API (config.js). */
(function () {
  'use strict';
  var CFG = window.PSHUB || {};
  var MOCK = !CFG.API_URL || CFG.API_URL === 'mock';
  var FLOW = { 'Requested': ['Under review', 'Rejected'], 'Under review': ['Approved', 'Rejected', 'Requested'], 'Approved': ['Scheduled', 'Rejected'], 'Scheduled': ['Delivered', 'Rejected'], 'Delivered': ['Closed'], 'Closed': ['Completed'], 'Completed': [], 'Rejected': [] };
  var NEEDS = { 'Requested': 60, 'Under review': 60, 'Approved': 60, 'Rejected': 60, 'Scheduled': 40, 'Delivered': 40, 'Closed': 40, 'Completed': 60 };
  var LEVEL = { 'Super Admin': 100, 'Admin': 80, 'Executive': 70, 'Manager': 60, 'PS Supervisor': 40 };
  var PATHS = ['Teacher', 'Admin', 'School', 'Other'];
  var PATH_NOTE = { Teacher: 'Teacher accreditation program', Admin: 'System administrator program', School: 'School program: Silver, Gold, Diamond Tech School', Other: 'Activation supervisor and trainer' };

  var I18N = {
    en: { dashboard: 'Dashboard', platforms: 'Overall Academies Performance', academies: 'Platforms', events: 'Programs', clients: 'Client data', groups: 'School Groups', team: 'Team hierarchy', requests: 'Training Requests', reqdash: 'Requests Dashboard', actions: 'Actions', reports: 'Reports', deck: 'Presentations', users: 'Users', settings: 'Settings', usage: 'Usage', assistant: 'Assistant', sec_training: 'Training', sec_data: 'Data', sec_admin: 'Admin', online: 'online', onlinenow: 'Online now', search: 'Search people, schools, courses...', refresh: 'Refresh', print: 'Print', export: 'Export CSV', logout: 'Log out', changepw: 'Change password', login: 'LOGIN', user: 'Username', pass: 'Password', remember: 'Remember me', forgot: 'Forgot password?', forgotmsg: 'Ask a PS Training HUB admin to reset your password.' },
    ar: { dashboard: 'لوحة التحكم', platforms: 'الأداء العام للأكاديميات', academies: 'المنصات', events: 'البرامج', clients: 'بيانات العملاء', groups: 'مجموعات المدارس', team: 'الهيكل التنظيمي', requests: 'طلبات التدريب', reqdash: 'لوحة الطلبات', actions: 'الإجراءات', reports: 'التقارير', deck: 'العروض التقديمية', users: 'المستخدمون', settings: 'الإعدادات', usage: 'الاستخدام', assistant: 'المساعد', sec_training: 'التدريب', sec_data: 'البيانات', sec_admin: 'الإدارة', online: 'متصل', onlinenow: 'المتصلون الآن', search: 'ابحث عن الأشخاص والمدارس والدورات...', refresh: 'تحديث', print: 'طباعة', export: 'تصدير CSV', logout: 'تسجيل الخروج', changepw: 'تغيير كلمة المرور', login: 'دخول', user: 'اسم المستخدم', pass: 'كلمة المرور', remember: 'تذكرني', forgot: 'نسيت كلمة المرور؟', forgotmsg: 'اطلب من مسؤول المنصة إعادة تعيين كلمة المرور.' }
  };
  var S = { token: null, user: null, real: null, viewAs: null, theme: 'dark', lang: 'en', route: 'dashboard', cache: {}, collapsed: false };
  function t(k) { return (I18N[S.lang] && I18N[S.lang][k]) || I18N.en[k] || k; }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { } }
  function ss(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { } }

  // ---------- tiny DOM helper (text is always set via textContent, never innerHTML)
  function h(tag, attrs) {
    var el = document.createElement(tag), kids = Array.prototype.slice.call(arguments, 2);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k]; if (v === false || v == null) return;
      if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v); else if (k === 'class') el.className = v; else if (k === 'value') el.value = v; else el.setAttribute(k, v === true ? '' : v);
    });
    (function add(list) { list.forEach(function (c) { if (c == null || c === false) return; if (Array.isArray(c)) add(c); else el.appendChild(c.nodeType ? c : document.createTextNode(String(c))); }); })(kids);
    return el;
  }
  function toast(msg, bad) { var x = h('div', { class: 'toast' + (bad ? ' e' : '') }, msg); document.getElementById('toasts').appendChild(x); setTimeout(function () { x.remove(); }, 4500); }
  var REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  /* count-up for plain numbers like 462, 16,648 or 49.3% (700 ms, decelerating); anything else is left as is */
  function countUp(el, text) {
    var m = /^([\d,]+(?:\.\d+)?)(%?)$/.exec(String(text)); el.textContent = text;
    if (!m || REDUCED) return;
    var to = parseFloat(m[1].replace(/,/g, '')), dec = (m[1].split('.')[1] || '').length, suf = m[2], t0 = null;
    function fmt(v) { return dec ? v.toFixed(dec) : Math.round(v).toLocaleString() + ''; }
    el.textContent = fmt(0) + suf;
    function step(ts) { if (t0 === null) t0 = ts; var k = Math.min(1, (ts - t0) / 700), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(to * e) + suf; if (k < 1) requestAnimationFrame(step); else el.textContent = text; }
    requestAnimationFrame(step);
  }
  function ring(frac, color) {
    var ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 36 36'); svg.setAttribute('class', 'ring');
    var bg = document.createElementNS(ns, 'circle'), fg = document.createElementNS(ns, 'circle');
    [bg, fg].forEach(function (c) { c.setAttribute('cx', 18); c.setAttribute('cy', 18); c.setAttribute('r', 15.9); c.setAttribute('fill', 'none'); c.setAttribute('stroke-width', 3.6); });
    bg.setAttribute('stroke', 'var(--line)'); fg.setAttribute('stroke', color || 'var(--ok)'); fg.setAttribute('pathLength', 100); fg.setAttribute('stroke-linecap', 'round'); fg.setAttribute('transform', 'rotate(-90 18 18)'); fg.style.strokeDasharray = Math.max(0, Math.min(1, frac)) * 100 + ' 100';
    svg.appendChild(bg); svg.appendChild(fg); return svg;
  }
  function ro() { return !!(S.user && S.user.role === 'Executive'); } /* Executive is view-only (same rule as the Hub backend) */
  function lvl() { return S.user ? (LEVEL[S.user.role] || 0) : 0; }
  function num(n) { return Number(n || 0).toLocaleString(); }
  function pct(n) { return (Number(n || 0) * 100).toFixed(1) + '%'; }

  // ---------- API
  // v1.1: thin progress bar at the top of the page while ANY request to the server is running
  var _busy = 0, _bar = null;
  function busy(d) {
    _busy = Math.max(0, _busy + d);
    if (!_bar) { _bar = document.createElement('div'); _bar.id = 'busybar'; _bar.setAttribute('role', 'progressbar'); _bar.setAttribute('aria-label', 'Loading'); _bar.appendChild(document.createElement('i')); document.body.appendChild(_bar); }
    _bar.classList.toggle('on', _busy > 0); document.body.classList.toggle('is-busy', _busy > 0);
  }
  /** v1.1: "Applying filters... 7s" line above the table, with a spinner and a running timer; also dims the summary tiles. */
  function mkStatus(dimEl) {
    var el = h('div', { class: 'applying', role: 'status', 'aria-live': 'polite' }, h('span', { class: 'spin' })), tx = h('span', {}), tm = null, t0 = 0, label = '';
    el.appendChild(tx); el.hidden = true;
    function paint() { var sec = Math.round((Date.now() - t0) / 1000); tx.textContent = label + '... ' + sec + 's' + (sec >= 8 ? '  (large data set, please wait)' : ''); }
    return { el: el,
      on: function (txt) { label = txt; t0 = Date.now(); paint(); el.hidden = false; if (dimEl) dimEl.classList.add('busy'); clearInterval(tm); tm = setInterval(paint, 1000); },
      off: function () { clearInterval(tm); el.hidden = true; if (dimEl) dimEl.classList.remove('busy'); } };
  }
  function api(action, params) {
    if (MOCK) return mockApi(action, params || {});
    var bodyObj = Object.assign({ action: action, token: S.token }, params || {});
    if (S.viewAs && !bodyObj._noView) bodyObj.viewAs = S.viewAs; delete bodyObj._noView;
    var quiet = !!bodyObj._quiet; delete bodyObj._quiet; // background calls (notifications) never show the top progress bar
    var body = JSON.stringify(bodyObj);
    if (!quiet) busy(1);
    return fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body, redirect: 'follow' })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) { if (/expired|not signed/i.test(j.error)) { doLogout(true); } throw new Error(j.error || 'Request failed'); } return j.data; })
      .then(function (d) { if (!quiet) busy(-1); return d; }, function (e) { if (!quiet) busy(-1); throw e; });
  }
  function load(key, action, params, force) {
    if (!force && S.cache[key]) return Promise.resolve(S.cache[key]);
    return api(action, params).then(function (d) { S.cache[key] = d; return d; });
  }

  // ---------- theme / language
  function applyPrefs() {
    document.documentElement.setAttribute('data-theme', S.theme);
    document.documentElement.setAttribute('dir', S.lang === 'ar' ? 'rtl' : 'ltr');
    document.documentElement.setAttribute('lang', S.lang);
  }
  function initPrefs() {
    S.theme = ls('pshub.theme') || 'dark'; // dark by default, like the CRM; the user's choice is remembered
    S.lang = ls('pshub.lang') || 'en'; applyPrefs();
  }
  function toggleTheme() { var d = document.documentElement; d.classList.add('theme-anim'); setTimeout(function () { d.classList.remove('theme-anim'); }, 350); S.theme = S.theme === 'dark' ? 'light' : 'dark'; ls('pshub.theme', S.theme); applyPrefs(); }
  function toggleLang() { S.lang = S.lang === 'en' ? 'ar' : 'en'; ls('pshub.lang', S.lang); applyPrefs(); render(true); }

  // ---------- auth
  function storeToken(tok, remember) { S.token = tok; if (remember) { ls('pshub.token', tok); ss('pshub.token', null); } else { ss('pshub.token', tok); ls('pshub.token', null); } }
  /** v1.4: multi-select dropdown with checkboxes for short lists (path, status, role, country, supervisor). */
  function mi(sel, val) { if (sel === undefined || sel === null || sel === '') return true; return Array.isArray(sel) ? (!sel.length || sel.indexOf(val) >= 0) : sel === val; }
  function fActive(v) { return Array.isArray(v) ? v.length > 0 : !!v; }
  function cleanFilters(f) { var o = {}; Object.keys(f).forEach(function (k) { var v = f[k]; if (Array.isArray(v)) { if (v.length === 1) o[k] = v[0]; else if (v.length > 1) o[k] = v.slice(); } else if (v) o[k] = v; }); return o; }
  function multiSel(st, key, label, opts, all, change) {
    var cur = st.f[key]; var chosen = Array.isArray(cur) ? cur.slice() : (cur ? [cur] : []);
    st.f[key] = chosen;
    var btn = h('button', { type: 'button', class: 'msbtn', 'aria-haspopup': 'listbox', 'aria-expanded': 'false' });
    var panel = h('div', { class: 'mspanel', role: 'listbox', hidden: true });
    function text() { return chosen.length === 0 ? all : chosen.length === 1 ? chosen[0] : chosen.length + ' selected'; }
    function paint() { btn.replaceChildren(h('span', { class: 'mstext' + (chosen.length ? ' on' : '') }, text()), h('i', { class: 'mscar' }, '▾')); }
    var list = h('div', { class: 'mslist' });
    var boxes = [];
    (opts || []).forEach(function (o) {
      var cb = h('input', { type: 'checkbox', checked: chosen.indexOf(o) >= 0, onchange: function () {
        var i = chosen.indexOf(o); if (cb.checked && i < 0) chosen.push(o); if (!cb.checked && i >= 0) chosen.splice(i, 1);
        st.f[key] = chosen; paint(); change(250); } });
      var row = h('label', { class: 'msrow', 'data-v': String(o).toLowerCase() }, cb, h('span', {}, o)); boxes.push({ row: row, cb: cb, o: o }); list.appendChild(row);
    });
    var q = (opts || []).length > 8 ? h('input', { type: 'text', class: 'mssearch', placeholder: 'Search...', oninput: function () { var v = q.value.toLowerCase(); boxes.forEach(function (b) { b.row.style.display = b.row.getAttribute('data-v').indexOf(v) >= 0 ? '' : 'none'; }); } }) : null;
    var foot = h('div', { class: 'msfoot' },
      h('button', { type: 'button', class: 'mslink', onclick: function () { chosen.length = 0; boxes.forEach(function (b) { b.cb.checked = false; }); st.f[key] = chosen; paint(); change(0); } }, 'Clear'),
      h('button', { type: 'button', class: 'mslink', onclick: function () { close(); } }, 'Done'));
    panel.appendChild(h('div', { class: 'msbody' }, q, list, foot));
    function close() { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('mousedown', outside, true); document.removeEventListener('keydown', esc, true); }
    function outside(e) { if (!wrap.contains(e.target)) close(); }
    function esc(e) { if (e.key === 'Escape') { close(); btn.focus(); } }
    function open() { document.querySelectorAll('.mspanel:not([hidden])').forEach(function (p) { p.hidden = true; }); panel.hidden = false; btn.setAttribute('aria-expanded', 'true'); document.addEventListener('mousedown', outside, true); document.addEventListener('keydown', esc, true); if (q) q.focus(); }
    btn.onclick = function () { panel.hidden ? open() : close(); };
    paint();
    var wrap = h('div', { class: 'ff msel' }, h('span', {}, label), btn, panel);
    return wrap;
  }
  /** v1.5: remembers the answer for the same filters and page for 5 minutes, so going back to a combination you already used is instant. */
  function memoApi(action, payload) {
    S.memo = S.memo || {}; var f = Object.assign({}, payload); delete f.facets;
    var key = action + '|' + (S.viewAs ? S.viewAs.role + ':' + (S.viewAs.name || '') : '') + '|' + JSON.stringify(f), hit = S.memo[key];
    if (hit && Date.now() - hit.t < 300000) return Promise.resolve(hit.d);
    return api(action, payload).then(function (d) { var keys = Object.keys(S.memo); if (keys.length > 40) delete S.memo[keys[0]]; S.memo[key] = { t: Date.now(), d: d }; return d; });
  }
  function logoImg(mode) {
    var base = (window.PSHUB && window.PSHUB.LOGO_BASE) || '/assets/';
    function im(file, cls) { return h('img', { class: 'lg ' + cls, src: base + file, alt: 'Classera' }); }
    if (mode === 'white') return h('span', { class: 'brandlogo' }, im('classera-logo-white-v1.png', 'lg-dark'));
    return h('span', { class: 'brandlogo' }, im('classera-logo-color-v1.png', 'lg-light'), im('classera-logo-white-v1.png', 'lg-dark'));
  }
  function doLogout(silent) { if (S.token && !silent) api('logout').catch(function () { }); ls('pshub.user', null); S._meChecked = false; S.token = null; S.user = null; S.real = null; S.viewAs = null; S.lastTrack = null; S.online = null; S.onlineOpen = false; S.lastPing = 0; S.cache = {}; S.memo = {}; S.trainerList = null; S.viewUsers = null; S.supLoading = false; ls('pshub.token', null); ss('pshub.token', null); render(); }

  var recaptchaId = null;
  function loginView() {
    var err = h('div', { class: 'err' }), u = h('input', { type: 'text', placeholder: t('user'), autocomplete: 'username' }), p = h('input', { type: 'password', placeholder: t('pass'), autocomplete: 'current-password' });
    var rem = h('input', { type: 'checkbox', id: 'rem' }), go = h('button', { class: 'go', type: 'submit' }, t('login'));
    var cap = h('div', { id: 'captcha', style: 'margin:0 0 12px' });
    var eye = h('button', { type: 'button', title: 'Show', onclick: function () { p.type = p.type === 'password' ? 'text' : 'password'; } }, svgIcon('eye'));
    var form = h('form', { class: 'box', onsubmit: function (e) {
      e.preventDefault(); err.textContent = ''; go.disabled = true; go.textContent = '...';
      var captcha = ''; if (CFG.RECAPTCHA_SITE_KEY && window.grecaptcha && recaptchaId !== null) captcha = window.grecaptcha.getResponse(recaptchaId);
      if (CFG.RECAPTCHA_SITE_KEY && !captcha) { err.textContent = 'Please complete the CAPTCHA'; go.disabled = false; return; }
      api('login', { username: u.value, password: p.value, captcha: captcha, remember: rem.checked }).then(function (d) {
        storeToken(d.token, rem.checked); S.user = S.real = d.user; p.value = ''; render();
      }).catch(function (x) { err.textContent = x.message; go.disabled = false; go.textContent = t('login'); form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake'); if (window.grecaptcha && recaptchaId !== null) window.grecaptcha.reset(recaptchaId); });
    } },
      h('div', { class: 'brand' }, logoImg()),
      h('h1', {}, 'Sign in to PS Training HUB'), h('p', { class: 'lead' }, 'Use the account the Partner Success team gave you.'),
      u, h('div', { class: 'pw' }, p, eye), cap, err,
      h('div', { class: 'row' }, h('label', {}, rem, ' ' + t('remember')), h('a', { href: '#', onclick: function (e) { e.preventDefault(); toast(t('forgotmsg')); } }, t('forgot'))),
      go,
      h('div', { class: 'foot' }, h('a', { href: '#', onclick: function (e) { e.preventDefault(); toggleLang(); } }, S.lang === 'en' ? 'العربية' : 'English'), ' · ', h('a', { href: '#', onclick: function (e) { e.preventDefault(); toggleTheme(); } }, S.theme === 'dark' ? 'Light' : 'Dark')));
    setTimeout(function () {
      if (!CFG.RECAPTCHA_SITE_KEY) return;
      function mount() { if (window.grecaptcha && window.grecaptcha.render && document.getElementById('captcha')) { recaptchaId = window.grecaptcha.render('captcha', { sitekey: CFG.RECAPTCHA_SITE_KEY }); } else setTimeout(mount, 400); }
      if (!window.grecaptcha) { var s = document.createElement('script'); s.src = 'https://www.google.com/recaptcha/api.js?render=explicit'; s.async = true; document.head.appendChild(s); }
      mount();
    }, 0);
    var rings = '<svg class="rings" viewBox="0 0 200 200" fill="none" stroke-linecap="round" aria-hidden="true"><circle cx="100" cy="100" r="92" stroke="#ffffff" stroke-opacity=".12" stroke-width="2"/><circle cx="100" cy="100" r="68" stroke="#ffffff" stroke-opacity=".12" stroke-width="2"/><circle cx="100" cy="100" r="44" stroke="#ffffff" stroke-opacity=".12" stroke-width="2"/><circle cx="100" cy="100" r="92" stroke="#2bc4a9" stroke-width="5" pathLength="100" stroke-dasharray="52 100" transform="rotate(-90 100 100)"/><circle cx="100" cy="100" r="68" stroke="#f0b445" stroke-width="5" pathLength="100" stroke-dasharray="38 100" transform="rotate(-90 100 100)"/><circle cx="100" cy="100" r="44" stroke="#9a8cff" stroke-width="5" pathLength="100" stroke-dasharray="24 100" transform="rotate(-90 100 100)"/></svg>';
    var lp = h('div', { class: 'lp' }, h('div', { class: 'brand' }, logoImg('white')),
      h('div', {}, h('h2', {}, 'Every certificate, enrollment and training request in one place.'), h('ul', {}, h('li', {}, h('i'), 'Certificate validity by path and by supervisor'), h('li', {}, h('i'), 'All Accreditation enrollments, certified or not'), h('li', {}, h('i'), 'Training requests from first ask to certificate'))), h('small', {}, 'Enterprise Classera portal. Authorized personnel only.'));
    lp.insertAdjacentHTML('afterbegin', rings);
    return h('div', { class: 'login' }, lp, h('div', { class: 'rp' }, form));
  }

  /** Pop-up. It closes without any action from the x button, a click outside, or the Escape key (the top pop-up only). */
  function modal(content) {
    var m = h('div', { class: 'modal', onclick: function (e) { if (e.target === m) m.remove(); } }, h('div', { class: 'card' }, h('button', { class: 'mx', type: 'button', 'aria-label': 'Close', title: 'Close', onclick: function () { m.remove(); } }, '\u00d7'), content));
    function onKey(e) { if (e.key !== 'Escape') return; var all = document.querySelectorAll('.modal'); if (!document.body.contains(m)) { document.removeEventListener('keydown', onKey); return; } if (all[all.length - 1] === m) { m.remove(); document.removeEventListener('keydown', onKey); } }
    document.addEventListener('keydown', onKey); document.body.appendChild(m); return m;
  }
  function strength(v) { var s = 0; if (v.length >= 10) s++; if (v.length >= 14) s++; if (/[A-Z]/.test(v) && /[a-z]/.test(v)) s++; if (/\d/.test(v)) s++; if (/[^A-Za-z0-9]/.test(v)) s++; return s; }
  function passwordDialog(forced) {
    var old = h('input', { type: 'password', autocomplete: 'current-password' }), n1 = h('input', { type: 'password', autocomplete: 'new-password' }), n2 = h('input', { type: 'password', autocomplete: 'new-password' });
    var mi = h('i', { style: 'width:0;background:var(--bad)' }), err = h('div', { class: 'err', style: 'color:var(--bad)' });
    n1.addEventListener('input', function () { var s = strength(n1.value); mi.style.width = (s * 20) + '%'; mi.style.background = s < 3 ? 'var(--bad)' : s < 5 ? 'var(--warn)' : 'var(--ok)'; });
    var m = modal(h('div', { class: 'f' }, h('h3', {}, forced ? 'Set a new password' : t('changepw')), forced ? h('p', { class: 'sub' }, 'Your password is temporary. Choose a new one to continue.') : null,
      h('label', {}, 'Current password'), old, h('label', {}, 'New password (min 10 characters)'), n1, h('div', { class: 'meter' }, mi), h('label', {}, 'Confirm new password'), n2, err,
      h('div', { style: 'margin-top:14px;display:flex;gap:8px;justify-content:flex-end' }, forced ? null : h('button', { class: 'btn', onclick: function () { m.remove(); } }, 'Cancel'),
        h('button', { class: 'btn p', onclick: function () {
          err.textContent = ''; if (n1.value.length < 10) { err.textContent = 'Use at least 10 characters'; return; } if (n1.value !== n2.value) { err.textContent = 'Passwords do not match'; return; }
          api('changePassword', { oldPassword: old.value, newPassword: n1.value }).then(function (d) { storeToken(d.token, !!ls('pshub.token')); S.user.mustChange = false; m.remove(); toast('Password changed'); render(); }).catch(function (x) { err.textContent = x.message; });
        } }, 'Save'))));
    if (forced) m.onclick = null;
  }

  // ---------- layout
  // v1.1: sidebar tabs listed in config.js HIDE_TABS are hidden from the team while they are in development.
  // A real Super Admin still sees them (dashed outline) unless previewing another role.
  function isHidden(n) { return (CFG.HIDE_TABS || []).indexOf(n) >= 0; }
  function vis(n) { return !isHidden(n) || showDev(n); }
  function linkOk(l) { var u = String(l.url || ''); if (u.charAt(0) !== '#') return true; return vis(u.replace(/^#\//, '').split('/')[0]); }
  function showDev(n) { return isHidden(n) && S.real && S.real.role === 'Super Admin' && !S.viewAs; }
  var NAV = [['dashboard'], ['events'], ['requests'], ['reqdash'], ['actions'], ['academies'], ['clients'], ['groups'], ['team'], ['reports'], ['deck'], ['users'], ['usage'], ['assistant'], ['settings']];
  // Sidebar groups. Only the order and the headings are new: who sees which tab is decided by the same filter as before.
  var NAVSEC = { events: 'training', requests: 'training', reqdash: 'training', actions: 'training', academies: 'data', clients: 'data', groups: 'data', team: 'data', reports: 'data', deck: 'data', users: 'admin', usage: 'admin', assistant: 'admin' };
  var ICON = {
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    platforms: '<path d="M12 3 3 8l9 5 9-5-9-5Z"/><path d="m3 13 9 5 9-5"/>',
    events: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4M16 2v4M3 10h18"/>',
    academies: '<path d="m2 9 10-5 10 5-10 5L2 9Z"/><path d="M6 11.5V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.5"/><path d="M22 9v6"/>',
    groups: '<circle cx="7" cy="8" r="2.5"/><circle cx="17" cy="8" r="2.5"/><circle cx="12" cy="16" r="2.5"/><path d="M9 9.5l2 4M15 9.5l-2 4"/>',
    team: '<rect x="9" y="3" width="6" height="5" rx="1.2"/><rect x="2.5" y="16" width="6" height="5" rx="1.2"/><rect x="15.5" y="16" width="6" height="5" rx="1.2"/><path d="M12 8v4M5.5 16v-4h13v4"/>',
    clients: '<path d="M4 21V9l8-5 8 5v12"/><path d="M9 21v-6h6v6"/>',
    bell: '<path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7 2.5 7h-17S6 15 6 9Z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
    requests: '<rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 4V3h6v1M9 11l1.5 1.5L13 10M9 16h6"/>',
    reqdash: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="m12 18 4-5"/><circle cx="12" cy="18" r="1"/>',
    actions: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 12 3 3 5-6"/>',
    deck: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4M7 12l3-3 3 2 4-4"/>',
    reports: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3c2.2.7 3.5 2.6 3.5 5.7"/>',
    usage: '<path d="M3 17l5-5 4 4 8-9"/><path d="M15 7h5v5"/>',
    assistant: '<path d="M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3Z"/><path d="M18 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8.8-2Z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>', refresh: '<path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4"/>', chev: '<path d="m9 6 6 6-6 6"/>'
  };
  function icon(n) { var sp = document.createElement('span'); sp.className = 'ic'; sp.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICON[n] || '') + '</svg>'; return sp; }
  function svgIcon(n) { var sp = document.createElement('span'); sp.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="width:16px;height:16px;display:block">' + (ICON[n] || '') + '</svg>'; return sp.firstChild; }
  function shell() {
    var counts = S.cache.counts || {};
    var side = h('nav', { class: 'side' }, NAV.filter(function (n) { return (n[0] !== 'users' || lvl() >= 80) && (n[0] !== 'reqdash' || lvl() >= 60) && (n[0] !== 'groups' || lvl() >= 60) && ((n[0] !== 'usage' && n[0] !== 'assistant') || (S.real && S.real.role === 'Super Admin' && !S.viewAs)) && (!isHidden(n[0]) || showDev(n[0])); }).map(function (n) {
      var badge = n[0] === 'requests' && counts.req ? h('span', { class: 'n', style: 'background:var(--active)' }, counts.req) : n[0] === 'actions' && counts.overdue ? h('span', { class: 'n' }, counts.overdue) : null;
      var link = h('a', { href: '#/' + (n[0] === 'academies' ? 'academies/accreditation' : n[0]), class: (S.route === n[0] ? 'on' : '') + (isHidden(n[0]) ? ' devhidden' : ''), title: isHidden(n[0]) ? 'Hidden from the team (HIDE_TABS in config.js)' : null }, icon(n[0]), h('span', { class: 'l' }, t(n[0])), badge);
      link._sec = NAVSEC[n[0]] || '';
      if (n[0] !== 'academies') return link;
      var fly = h('div', { class: 'fly', role: 'menu' }, [['elearning', 'eLearning'], ['accreditation', 'Accreditation'], ['enrichment', 'Enrichment'], ['performance', t('platforms')]].map(function (x) {
        var soon = false;
        return h('a', { href: '#/academies/' + x[0], role: 'menuitem', class: (S.route === 'academies' && S.sub === x[0] ? 'on' : '') + (soon ? ' soon' : '') }, h('span', { class: 'l' }, x[1]), soon ? h('span', { class: 'soon-tag' }, 'Soon') : null);
      }));
      var grp = h('div', { class: 'navgrp' }, link, fly);
      grp._sec = link._sec;
      function place() { var b = grp.getBoundingClientRect(); fly.style.top = b.top + 'px'; if (document.dir === 'rtl' || document.documentElement.dir === 'rtl') { fly.style.right = (window.innerWidth - b.right + b.width + 6) + 'px'; fly.style.left = 'auto'; } else { fly.style.left = (b.right + 6) + 'px'; } }
      var closeT = 0;
      grp.addEventListener('mouseenter', function () { clearTimeout(closeT); place(); grp.classList.add('open'); });
      grp.addEventListener('mouseleave', function () { clearTimeout(closeT); closeT = setTimeout(function () { grp.classList.remove('open'); }, 250); });
      grp.addEventListener('focusin', function () { place(); grp.classList.add('open'); });
      grp.addEventListener('focusout', function (e) { if (!grp.contains(e.relatedTarget)) grp.classList.remove('open'); });
      fly.addEventListener('click', function () { clearTimeout(closeT); grp.classList.remove('open'); });
      return grp;
    }).reduce(function (a, el) {
      var sec = el._sec || '', last = a.length ? a[a.length - 1]._sec : '';
      if (sec && sec !== last) a.push(Object.assign(h('div', { class: 'navsec', role: 'presentation' }, h('span', {}, t('sec_' + sec))), { _sec: sec }));
      a.push(el); return a;
    }, []), h('div', { class: 'ver' }, 'v1.0 · Sheets-backed'));
    var menu = null;
    var chip = h('div', { class: 'chip', onclick: function () {
      if (menu) { menu.remove(); menu = null; return; }
      menu = h('div', { class: 'menu' }, h('div', { class: 'mhead' }, h('b', {}, S.user.name || S.user.username), h('small', {}, S.user.email || ''), h('span', { class: 'mrole' }, S.user.role)), h('button', { class: 'trow', role: 'switch', 'aria-checked': String(S.lang === 'ar'), onclick: toggleLang }, h('span', {}, S.lang === 'ar' ? 'اللغة العربية' : 'Arabic language'), h('i', { class: 'sw' + (S.lang === 'ar' ? ' on' : '') })), h('button', { class: 'trow', role: 'switch', 'aria-checked': String(S.theme === 'dark'), onclick: function () { toggleTheme(); render(true); } }, h('span', {}, S.lang === 'ar' ? 'الوضع الداكن' : 'Dark mode'), h('i', { class: 'sw' + (S.theme === 'dark' ? ' on' : '') })), h('button', { onclick: function () { passwordDialog(false); } }, t('changepw')), h('button', { onclick: function () { menu.remove(); menu = null; startTour(true); } }, (TOUR_TXT[S.lang] || TOUR_TXT.en).menu), h('button', { onclick: function () { feedbackDialog(); } }, S.lang === 'ar' ? 'قيّم تجربتك' : 'Rate your experience'), h('button', { onclick: function () { doLogout(); } }, t('logout'))); chip.appendChild(menu);
    } }, h('div', { class: 'av' }, (S.user.name || '?').charAt(0).toUpperCase()), h('span', { class: 'cname' }, String(S.user.name || S.user.username || '').split(' ')[0]));
    chip.title = (S.user.name || S.user.username || '') + ' · ' + S.user.role;
    var q = h('input', { id: 'gsearch', placeholder: t('search'), 'aria-label': t('search'), onkeydown: function (e) { if (e.key === 'Enter' && q.value.trim()) { S.search = q.value.trim(); location.hash = '#/academies/accreditation'; render(); } } });
    var top = h('header', { class: 'top' },
      h('button', { class: 'pill', 'aria-label': 'Menu', onclick: function () { if (window.innerWidth <= 800) { var sh = document.querySelector('.shell'); if (sh) sh.classList.toggle('navopen'); } else { S.collapsed = !S.collapsed; render(true); } } }, svgIcon('menu')),
      h('div', { class: 'brand' }, logoImg()),
      h('div', { class: 'title' }, 'PS Training HUB'), h('label', { class: 'sbox' }, q, h('kbd', {}, '/')),
      bellChip(), onlineChip(),
      chip);
    var main = h('main', { class: 'main', id: 'main' }); if (!S.cache.notif) setTimeout(loadNotif, 2500); // v3.12: let the page data go first
    side.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('a')) { var sh = document.querySelector('.shell'); if (sh) sh.classList.remove('navopen'); } });
    if (S.real && (LEVEL[S.real.role] || 0) >= 80) top.insertBefore(viewAsControl(), chip);
    if (S.viewAs) main.appendChild(h('div', { class: 'vbar' }, h('span', {}, 'Viewing as ' + S.viewAs.role + (S.viewAs.name ? ' · ' + S.viewAs.name : '') + '. Read-only preview of what this role sees.'), h('button', { class: 'btn', onclick: function () { setView(null); } }, 'Exit preview')));
    return { el: h('div', { class: 'shell' + (S.collapsed ? ' collapsed' : '') }, top, side, main), main: main };
  }

  // ---------- v3.22: guided tour (first sign in, and "Take the tour" in the account menu)
  var TOUR_TXT = {
    en: { next: 'Next', back: 'Back', skip: 'Skip tour', done: 'Finish', of: 'of', menu: 'Take the tour' },
    ar: { next: 'التالي', back: 'السابق', skip: 'تخطي الجولة', done: 'إنهاء', of: 'من', menu: 'ابدأ الجولة' }
  };
  /** Each stop: a selector to point at, a title and a text in both languages. A stop whose element is not on the page (the role does not see it) is skipped. */
  var TOUR_STEPS = [
    { sel: '.top .title', en: ['Welcome to PS Training HUB', 'One place for the training plan, requests, platform numbers and clients. This short tour shows where things are.'], ar: ['أهلا بك في PS Training HUB', 'مكان واحد لخطة التدريب والطلبات وأرقام المنصات والعملاء. هذه جولة قصيرة توضح أماكن كل شيء.'] },
    { sel: '.side', en: ['Your menu', 'Pages are grouped by Training, Data and Admin. You only see the pages your role can use.'], ar: ['القائمة', 'الصفحات مقسمة إلى التدريب والبيانات والإدارة. تظهر لك فقط الصفحات المتاحة لدورك.'] },
    { sel: '.side a[href="#/events"]', en: ['Programs', 'The Programs dashboard: KPI weight achieved per program, then the breakdown and every event.'], ar: ['البرامج', 'لوحة البرامج: نسبة تحقيق وزن المؤشرات لكل برنامج، ثم التفاصيل وكل الفعاليات.'] },
    { sel: '.side a[href="#/requests"]', en: ['Training requests', 'Create a request in four short steps, follow it from review to closing, and record the session details.'], ar: ['طلبات التدريب', 'أنشئ الطلب في أربع خطوات قصيرة وتابعه من المراجعة حتى الإغلاق وسجل بيانات الجلسة.'] },
    { sel: '.side a[href="#/actions"]', en: ['Actions', 'Follow up tasks given to you or by you. Overdue ones show a red number.'], ar: ['المهام', 'مهام المتابعة المسندة إليك أو منك. المتأخرة تظهر برقم أحمر.'] },
    { sel: '.side .navgrp', en: ['Academies', 'Enrollments and certificates for eLearning, Accreditation and Enrichment. Hover to pick a platform, then filter and export.'], ar: ['الأكاديميات', 'التسجيلات والشهادات في التعلم الإلكتروني والاعتماد والإثراء. مرر للاختيار ثم صفِّ وصدّر.'] },
    { sel: '.side a[href="#/clients"]', en: ['Clients', 'Your schools and groups from the CRM. Export gives every row that matches the filters.'], ar: ['العملاء', 'مدارسك ومجموعاتك من نظام العملاء. التصدير يشمل كل الصفوف المطابقة للفلاتر.'] },
    { sel: '#gsearch', en: ['Search', 'Press / anywhere to search people, schools and courses.'], ar: ['البحث', 'اضغط / في أي مكان للبحث عن الأشخاص والمدارس والدورات.'] },
    { sel: '.top .chip', en: ['Your account', 'Change your password, rate the HUB, or take this tour again from here.'], ar: ['حسابك', 'غيّر كلمة المرور أو قيّم المنصة أو أعد هذه الجولة من هنا.'] }
  ];
  function tourKey() { return 'psh.tour.v1.' + (S.real && S.real.username || (S.user && S.user.username) || 'u'); }
  function startTour(manual, custom) {
    if (document.getElementById('tour')) return;
    var L = TOUR_TXT[S.lang] || TOUR_TXT.en, rtl = S.lang === 'ar';
    var steps = (custom || TOUR_STEPS).filter(function (x) { var el = document.querySelector(x.sel); return el && el.offsetParent !== null; });
    if (!steps.length) return;
    var i = 0, ring = h('div', { class: 'tour-ring' }), pop = h('div', { class: 'tour-pop', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'tour-t', dir: rtl ? 'rtl' : 'ltr' });
    var root = h('div', { id: 'tour' }, ring, pop);
    function finish() { if (!custom) ls(tourKey(), '1'); document.removeEventListener('keydown', onKey); window.removeEventListener('resize', place); root.remove(); }
    function onKey(e) { if (e.key === 'Escape') finish(); else if (e.key === 'ArrowRight') go(rtl ? -1 : 1); else if (e.key === 'ArrowLeft') go(rtl ? 1 : -1); }
    function go(d) { var n = i + d; if (n < 0) return; if (n >= steps.length) { finish(); return; } i = n; place(); }
    function place() {
      var st = steps[i], el = document.querySelector(st.sel), tx = st[S.lang] || st.en;
      if (!el) { go(1); return; }
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      var b = el.getBoundingClientRect(), pad = 6;
      ring.style.cssText = 'top:' + (b.top - pad) + 'px;left:' + (b.left - pad) + 'px;width:' + (b.width + pad * 2) + 'px;height:' + (b.height + pad * 2) + 'px';
      var last = i === steps.length - 1;
      pop.replaceChildren(h('h3', { id: 'tour-t' }, tx[0]), h('p', {}, tx[1]),
        h('div', { class: 'tour-foot' }, h('span', { class: 'sub', style: 'margin:0' }, (i + 1) + ' ' + L.of + ' ' + steps.length),
          h('span', { class: 'tour-btns' }, last ? null : h('button', { class: 'btn', type: 'button', onclick: finish }, L.skip), i > 0 ? h('button', { class: 'btn', type: 'button', onclick: function () { go(-1); } }, L.back) : null, h('button', { class: 'btn p', type: 'button', onclick: function () { go(1); } }, last ? L.done : L.next))));
      var pw = Math.min(330, window.innerWidth - 24), px, py;
      pop.style.width = pw + 'px';
      var side = b.right + 16 + pw <= window.innerWidth ? 'right' : (b.left - 16 - pw >= 0 ? 'left' : 'below');
      if (side === 'right') { px = b.right + 16; py = Math.max(12, Math.min(window.innerHeight - 220, b.top)); }
      else if (side === 'left') { px = b.left - 16 - pw; py = Math.max(12, Math.min(window.innerHeight - 220, b.top)); }
      else { px = Math.max(12, Math.min(window.innerWidth - pw - 12, b.left)); py = Math.min(window.innerHeight - 220, b.bottom + 14); }
      pop.style.left = px + 'px'; pop.style.top = py + 'px';
      var nb = pop.querySelector('.btn.p'); if (nb) nb.focus({ preventScroll: true });
    }
    document.body.appendChild(root); document.addEventListener('keydown', onKey); window.addEventListener('resize', place); place();
  }
  /** Tour of the Training Requests page (button "Tour" next to Guide). Stops for things the role cannot see are skipped. */
  var REQ_TOUR = [
    { sel: '.ph .acts .btn.p', en: ['Create a request', 'Four short steps: client (existing or new), audience, session date and hours, then a review before you submit. Less than 72 hours and 3 working days notice needs an exception reason.'], ar: ['إنشاء طلب', 'أربع خطوات قصيرة: العميل (حالي أو جديد)، الجمهور، موعد الجلسة وساعاتها، ثم مراجعة قبل الإرسال. أقل من 72 ساعة و3 أيام عمل يحتاج سبب استثناء.'] },
    { sel: '.rq-forms', en: ['Session forms and kit', 'Share the attendance form and the survey with every session, and open the training kit.'], ar: ['نماذج الجلسة', 'شارك نموذج الحضور والاستبيان في كل جلسة وافتح حقيبة التدريب.'] },
    { sel: '.flow', en: ['Where every request stands', 'Requested, Under review, Approved, Scheduled, Delivered, Closed, Completed or Rejected. Click a stage to show only those requests.'], ar: ['حالة كل طلب', 'مطلوب، قيد المراجعة، معتمد، مجدول، تم التنفيذ، مغلق، مكتمل أو مرفوض. اضغط على مرحلة لعرض طلباتها فقط.'] },
    { sel: '.rqtools', en: ['Find, size and shape the list', 'Search by client, ID, country, supervisor or trainer, choose rows per page, and pick the columns you want. Export gives every filtered row.'], ar: ['البحث وتنظيم القائمة', 'ابحث بالعميل أو الرقم أو الدولة أو المشرف أو المدرب، واختر عدد الصفوف والأعمدة. التصدير يشمل كل الصفوف المصفاة.'] },
    { sel: '.holder-rq table tbody tr', en: ['Open a request', 'Click a row to see the details, change the trainer, record the session (meeting link, invite, attendees, survey) and move the request to its next status. The Attention column shows what is still missing.'], ar: ['فتح الطلب', 'اضغط على صف لعرض التفاصيل وتغيير المدرب وتسجيل الجلسة (رابط الاجتماع والدعوة والحضور والاستبيان) ونقل الطلب للحالة التالية. عمود الانتباه يوضح ما ينقص.'] },
    { sel: '.ph .acts .rq-check', en: ['Trainer checklist', 'A reminder for before, during and after each session. Ticks are saved on your device.'], ar: ['قائمة المدرب', 'تذكير لما قبل الجلسة وأثناءها وبعدها. العلامات تحفظ على جهازك.'] },
    { sel: '.ph .acts .rq-guide', en: ['Guide', 'The full step by step guide to requesting, approving, running and closing a training session.'], ar: ['الدليل', 'الدليل الكامل لطلب جلسة التدريب واعتمادها وتنفيذها وإغلاقها.'] }
  ];
  function maybeStartTour() {
    if (S.tourChecked || !S.user || S.user.mustChange || S.route !== 'dashboard') return; S.tourChecked = true;
    if (ls(tourKey())) return;
    setTimeout(function () { if (!document.querySelector('.modal') && !ls(tourKey())) startTour(false); }, 1800);
  }
  function viewAsControl() {
    var own = LEVEL[S.real.role] || 0, sel = h('select', { class: 'viewas vtop', title: 'View the portal as another role', 'aria-label': 'View as' });
    sel.appendChild(h('option', { value: '' }, 'View as: Myself'));
    ['Admin', 'Executive', 'Manager', 'PS Supervisor'].filter(function (r) { return LEVEL[r] <= own && r !== S.real.role; }).forEach(function (r) { sel.appendChild(h('option', { value: r + '|' }, 'View as: ' + r)); });
    (S.viewUsers || []).forEach(function (u) { sel.appendChild(h('option', { value: u.role + '|' + u.name }, '   ' + u.role + ': ' + u.name)); });
    sel.value = S.viewAs ? S.viewAs.role + '|' + (S.viewAs.name || '') : '';
    sel.addEventListener('change', function () { var v = sel.value; if (!v) return setView(null); var a = v.split('|'); setView({ role: a[0], name: a[1] || '' }); });
    if (!S.viewUsers && !S.supLoading) { S.supLoading = true; api('users', { _noView: true }).then(function (u) { S.viewUsers = u.filter(function (x) { return String(x.active).toUpperCase() !== 'FALSE' && LEVEL[x.role] && LEVEL[x.role] <= own && x.name && x.name !== S.real.name; }).map(function (x) { return { role: x.role, name: x.name }; }).sort(function (a, c) { return LEVEL[c.role] - LEVEL[a.role] || a.name.localeCompare(c.name); }); render(true); }).catch(function () { S.viewUsers = []; }); }
    return sel;
  }
  function setView(v) {
    S.viewAs = v; S.user = v ? Object.assign({}, S.real, { role: v.role, name: v.name || S.real.name }) : S.real;
    S.cache = {}; S.memo = {}; S.certState = null; S.enrState = null;
    if (S.route === 'users' && lvl() < 80) location.hash = '#/dashboard';
    if (S.route === 'reqdash' && lvl() < 60) location.hash = '#/dashboard';
    toast(v ? 'Previewing as ' + v.role + (v.name ? ' · ' + v.name : '') : 'Back to your own view'); render(true);
  }
  function pickSup(n) { S.certState = { page: 1, period: '', f: { supervisor: n } }; S.accTab = 'certificates'; location.hash = '#/academies/accreditation'; }
  function head(title, sub, acts) { return h('div', { class: 'ph' }, h('div', {}, h('h2', {}, title), h('p', {}, sub || '')), h('div', { class: 'acts', style: 'display:flex;gap:8px' }, acts || [])); }
  function skeleton() { return h('div', { class: 'card' }, h('div', { class: 'sk', style: 'width:40%' }), h('div', { class: 'sk' }), h('div', { class: 'sk', style: 'width:70%' })); }
  function kpi(label, val, sub) { var v = h('div', { class: 'v' }); countUp(v, val); return h('div', { class: 'card kpi' }, h('div', { class: 'lb' }, label), v, h('div', { class: 's' }, sub || '')); }
  function pathKpi(p, r0) {
    var c = r0 ? kpi(p + ' path', pct(r0.validPct), num(r0.valid) + ' valid · ' + num(r0.expired) + ' expired') : kpi(p + ' path', '-', 'no data');
    c.classList.add('click'); c.title = 'Open ' + p + ' details'; c.tabIndex = 0;
    if (r0) { c.classList.add('hasring'); c.appendChild(ring(Number(r0.validPct))); }
    var go = function () { S.pathTab = p; location.hash = '#/academies/performance'; };
    c.addEventListener('click', go); c.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); }); return c;
  }
  function rankList(items, fmt, max, onPick) {
    if (!items.length) return h('div', { class: 'empty' }, 'No data yet');
    max = max || Math.max.apply(null, items.map(function (i) { return i.v; })) || 1;
    return h('div', {}, items.map(function (it, i) { return h('div', Object.assign({ class: 'rank' + (onPick ? ' pick' : '') }, onPick ? { title: 'Show certificates for ' + it.n, onclick: function () { onPick(it.n); } } : {}), h('span', { class: 'no' }, i + 1), h('span', { class: 'nm' }, it.n), h('span', { class: 'vl' }, fmt(it.v)), h('div', { class: 'bar' }, h('i', { style: 'width:' + Math.min(100, (it.v / max) * 100) + '%' }))); }));
  }
  /** Table. opt.sortable === false switches sorting off (server paged data); opt.onSort + opt.sort let the caller sort across pages. */
  // ---------- column menu: sort, filter by value and see what a column holds (opt-in per table through opt.filt)
  var _cm = null, _cmAt = 0;
  function closeColMenu() { if (_cm) { _cm.remove(); _cm = null; } }
  document.addEventListener('click', function (e) { if (_cm && !_cm.contains(e.target) && !(e.target.closest && e.target.closest('.thf'))) closeColMenu(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeColMenu(); });
  window.addEventListener('resize', closeColMenu);
  document.addEventListener('scroll', function (e) { if (_cm && Date.now() - _cmAt > 400 && !_cm.contains(e.target)) closeColMenu(); }, true);
  function colKind(vs) {
    var v = vs.filter(function (x) { return x.v !== ''; }); if (!v.length) return 'Text';
    if (v.every(function (x) { return /^-?\d+(\.\d+)?$/.test(x.v); })) return 'Number';
    if (v.every(function (x) { return /^\d{4}-\d{2}-\d{2}/.test(x.v); })) return 'Date';
    return 'Text';
  }
  /** F = { sel: {colId: [values]}, vals(c) -> [{v, n}], set(c, array|null), sortBy(c, dir) }. Values and counts already respect the table's other filters. */
  function openColMenu(btn, c, F) {
    closeColMenu();
    var vs = F.vals(c), kind = colKind(vs), cur = F.sel[c.id] || null, pick = {};
    vs.forEach(function (x) { pick[x.v] = cur ? cur.indexOf(x.v) >= 0 : true; });
    var lab = kind === 'Number' ? ['Smallest first', 'Largest first'] : kind === 'Date' ? ['Oldest first', 'Newest first'] : ['A to Z', 'Z to A'];
    var q = h('input', { type: 'search', placeholder: 'Search values...', 'aria-label': 'Search values' }), list = h('div', { class: 'cmlist' }), info = h('div', { class: 'cmsum' });
    function count() { var n = vs.filter(function (x) { return pick[x.v]; }).length; info.textContent = n + ' of ' + vs.length + ' selected'; }
    function shown() { var t = q.value.trim().toLowerCase(); return vs.filter(function (x) { return !t || (x.v || '(blank)').toLowerCase().indexOf(t) >= 0; }); }
    function paint() {
      var sh = shown();
      list.replaceChildren.apply(list, sh.length ? sh.map(function (x) {
        var cb = h('input', { type: 'checkbox', checked: !!pick[x.v], onchange: function () { pick[x.v] = cb.checked; count(); } });
        return h('label', { class: 'cmrow' }, cb, h('span', { class: 'cmv', title: x.v || '(blank)' }, x.v || '(blank)'), h('small', {}, String(x.n)));
      }) : [h('div', { class: 'cmnone' }, 'No matching values')]);
      count();
    }
    q.addEventListener('input', paint);
    function setShown(on) { shown().forEach(function (x) { pick[x.v] = on; }); paint(); }
    function apply() {
      var sel = vs.filter(function (x) { return pick[x.v]; }).map(function (x) { return x.v; });
      if (!sel.length) { toast('Pick at least one value, or use Clear filter', true); return; }
      closeColMenu(); F.set(c, sel.length === vs.length ? null : sel);
    }
    var m = h('div', { id: 'colmenu', class: 'colmenu', role: 'dialog', 'aria-label': 'Column menu' },
      h('div', { class: 'cmhd' }, h('b', {}, typeof c.h === 'string' ? c.h : c.id), h('small', {}, kind + ' column, ' + vs.length + ' different value' + (vs.length === 1 ? '' : 's'))),
      h('div', { class: 'cmsort' }, h('button', { class: 'btn', onclick: function () { closeColMenu(); F.sortBy(c, 1); } }, '↑ ' + lab[0]), h('button', { class: 'btn', onclick: function () { closeColMenu(); F.sortBy(c, -1); } }, '↓ ' + lab[1])),
      q, h('div', { class: 'cmtools' }, h('button', { class: 'lnk', onclick: function () { setShown(true); } }, 'Select all'), h('button', { class: 'lnk', onclick: function () { setShown(false); } }, 'Clear all'), info),
      list,
      h('div', { class: 'cmfoot' }, h('button', { class: 'btn', disabled: !cur, onclick: function () { closeColMenu(); F.set(c, null); } }, 'Clear filter'), h('button', { class: 'btn p', onclick: apply }, 'Apply')));
    document.body.appendChild(m); _cm = m; _cmAt = Date.now(); paint();
    var r = btn.getBoundingClientRect(), mw = m.offsetWidth, mh = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(r.left, window.innerWidth - mw - 8)) + 'px'; m.style.top = Math.max(8, Math.min(r.bottom + 4, window.innerHeight - mh - 8)) + 'px';
    try { q.focus({ preventScroll: true }); } catch (e) { q.focus(); }
  }
  function table(cols, rows, onRow, opt) {
    opt = opt || {}; var local = opt.sortable !== false && !opt.onSort, st = { i: -1, dir: 1 };
    function val(c, r) { var v = c.f ? c.f(r) : r[c.k]; if (v && v.nodeType) v = v.textContent; return v == null ? '' : v; }
    function cmp(a, b) { var re = /^-?[\d,]*\.?\d+%?$/, x = String(a).trim(), y = String(b).trim(); if (re.test(x) && re.test(y)) return parseFloat(x.replace(/[,%]/g, '')) - parseFloat(y.replace(/[,%]/g, '')); return x.localeCompare(y, undefined, { numeric: true, sensitivity: 'base' }); }
    var body = h('tbody'), ths = [];
    function draw() {
      var list = rows.slice(); if (local && st.i >= 0) { var c = cols[st.i]; list.sort(function (a, b) { return st.dir * cmp(val(c, a), val(c, b)); }); }
      body.replaceChildren.apply(body, list.length ? list.map(function (r) { return h('tr', onRow ? { style: 'cursor:pointer', onclick: function () { onRow(r); } } : {}, cols.map(function (c) { var v = c.f ? c.f(r) : r[c.k]; return h('td', c.nw || /^\d{4}-\d{2}-\d{2}/.test(String(v)) ? { class: 'nw' } : {}, v == null ? '' : v); })); }) : [h('tr', {}, h('td', { colspan: cols.length, class: 'empty' }, 'Nothing here yet. Adjust the filters or check back after the next data refresh.'))]);
    }
    var head = h('tr', {}, cols.map(function (c, i) {
      var can = (local && rows.length > 1) || (opt.onSort && c.k), isOn = opt.sort && c.k && opt.sort.k === c.k;
      var th = h('th', { class: (can ? 'sortable' : '') + (isOn ? ' sorted' + (opt.sort.dir < 0 ? ' desc' : '') : ''), 'aria-sort': isOn ? (opt.sort.dir < 0 ? 'descending' : 'ascending') : null }, c.h, can ? h('span', { class: 'arr' }, '↑') : null);
      if (opt.filt && c.k) {
        var on = !!opt.filt.sel[c.id]; th.classList.add('hasf');
        th.appendChild(h('button', { class: 'thf' + (on ? ' on' : ''), type: 'button', 'aria-label': 'Sort and filter ' + (typeof c.h === 'string' ? c.h : c.id), title: on ? 'Filtered: ' + opt.filt.sel[c.id].length + ' value(s). Click to change.' : 'Sort, filter and see the values in this column', onclick: function (e) { e.stopPropagation(); openColMenu(e.currentTarget, c, opt.filt); } }, '▾'));
      }
      if (can) th.addEventListener('click', function () {
        if (opt.onSort) return opt.onSort(c);
        st.dir = st.i === i ? -st.dir : 1; st.i = i; ths.forEach(function (x, k) { x.classList.toggle('sorted', k === i); x.classList.toggle('desc', k === i && st.dir < 0); }); draw();
      });
      ths.push(th); return th;
    }));
    draw();
    return h('div', { class: 'tw' }, h('table', {}, h('thead', {}, head), body));
  }
  function csv(rows, name) {
    if (!rows.length) { toast('Nothing to export', true); return; }
    var keys = Object.keys(rows[0]); function esc(v) { v = v == null ? '' : String(v); if (/^[=+\-@]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }
    var out = '﻿' + keys.map(esc).join(',') + '\n' + rows.map(function (r) { return keys.map(function (k) { return esc(r[k]); }).join(','); }).join('\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([out], { type: 'text/csv;charset=utf-8' })); a.download = name + '-' + new Date().toISOString().slice(0, 10) + '.csv'; document.body.appendChild(a); a.click(); a.remove();
  }
  /** Export of everything that matches the current filters (all pages), taken from the rows already loaded. getRows can be swapped for a column aware version. */
  function filteredExport(getRows, name, shaped) {
    function rows() { return shaped ? shaped() : getRows(); }
    return h('span', { style: 'display:inline-flex;gap:6px' }, h('button', { class: 'btn', title: 'Every row that matches the filters, on all pages', onclick: function () { csv(rows(), name); } }, t('export') + ' (filtered)'), h('button', { class: 'btn', title: 'Every row that matches the filters, on all pages', onclick: function () { xlsx(rows(), name); } }, 'Excel (filtered)'));
  }
  function exportBtn(dataset) { function go(fn) { return function () { api('export', { dataset: dataset }).then(function (r) { fn(r, dataset); }).catch(function (e) { toast(e.message, true); }); }; } return h('span', { style: 'display:inline-flex;gap:6px' }, h('button', { class: 'btn', onclick: go(csv) }, t('export')), h('button', { class: 'btn', onclick: go(function (r, d) { xlsx(r, d); }) }, 'Excel')); }

  // ---------- v2.1: show/hide columns (remembered per table in this browser) and column-aware CSV export
  function colStore(key) { try { var v = JSON.parse(localStorage.getItem('psh.cols.' + key) || 'null'); if (Array.isArray(v)) return v; } catch (e) { /* storage unavailable */ } return null; }
  function colSave(key, v) { try { localStorage.setItem('psh.cols.' + key, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
  function visibleCols(key, cols) { var s = colStore(key); return cols.filter(function (c) { return s ? s.indexOf(c.id) >= 0 : c.def !== false; }); }
  function exportCols(rows, key, cols) { var vc = visibleCols(key, cols); return rows.map(function (r) { var o = {}; vc.forEach(function (c) { o[c.h] = r[c.k]; }); return o; }); }
  function colChooser(key, cols, redraw) {
    var wrap = h('div', { style: 'position:relative;display:inline-block' }), panel = h('div', { class: 'card', style: 'display:none;position:absolute;right:0;top:110%;z-index:30;min-width:240px;padding:12px;max-height:60vh;overflow:auto;box-shadow:0 8px 24px rgba(0,0,0,.18)' });
    function cur() { return visibleCols(key, cols).map(function (c) { return c.id; }); }
    function build() {
      var on = cur();
      panel.replaceChildren.apply(panel, [h('div', { style: 'display:flex;gap:6px;margin-bottom:8px' },
        h('button', { class: 'btn', onclick: function () { colSave(key, cols.map(function (c) { return c.id; })); build(); redraw(); } }, 'Select all'),
        h('button', { class: 'btn', onclick: function () { colSave(key, null); build(); redraw(); } }, 'Reset'))].concat(
        cols.map(function (c) {
          var cb = h('input', { type: 'checkbox', style: 'width:auto', onchange: function () { var now = cur(); var i = now.indexOf(c.id); if (cb.checked && i < 0) now.push(c.id); else if (!cb.checked && i >= 0) { if (now.length === 1) { cb.checked = true; return; } now.splice(i, 1); } colSave(key, cols.filter(function (x) { return now.indexOf(x.id) >= 0; }).map(function (x) { return x.id; })); redraw(); } });
          cb.checked = on.indexOf(c.id) >= 0;
          return h('label', { style: 'display:flex;align-items:center;gap:8px;margin:4px 0;font-weight:400;cursor:pointer' }, cb, c.h);
        })));
    }
    build();
    var btn = h('button', { class: 'btn', title: 'Choose which columns to show and export', onclick: function (e) { e.stopPropagation(); build(); panel.style.display = panel.style.display === 'none' ? 'block' : 'none'; } }, 'Columns ▾');
    document.addEventListener('click', function (e) { if (wrap.isConnected && !panel.contains(e.target)) panel.style.display = 'none'; });
    wrap.appendChild(btn); wrap.appendChild(panel); return wrap;
  }
  var CERT_COLS = [{ id: 'name', h: 'Name', k: 'name' }, { id: 'userId', h: 'User ID', k: 'userId', def: false }, { id: 'path', h: 'Path', k: 'path' }, { id: 'role', h: 'Role', k: 'role', def: false }, { id: 'school', h: 'School', k: 'school' }, { id: 'schoolId', h: 'School ID', k: 'schoolId' }, { id: 'group', h: 'Group', k: 'groupName' }, { id: 'groupId', h: 'Group ID', k: 'groupId' }, { id: 'country', h: 'Country', k: 'country', def: false }, { id: 'course', h: 'Course', k: 'course' }, { id: 'issued', h: 'Issued', k: 'issueDate' }, { id: 'expires', h: 'Expires', k: 'expiresOn' }, { id: 'rank', h: 'Certificate', k: 'rank' }, { id: 'status', h: 'Status', k: 'status', f: function (r) { return h('span', { class: 'tag ' + (r.status === 'Valid' ? 'ok' : 'bad') }, r.status); } }, { id: 'supervisor', h: 'Supervisor', k: 'supervisor' }];
  var ENR_COLS = [{ id: 'name', h: 'Name', k: 'name' }, { id: 'path', h: 'Path', k: 'path' }, { id: 'role', h: 'Role', k: 'role', def: false }, { id: 'school', h: 'School', k: 'school' }, { id: 'schoolId', h: 'School ID', k: 'schoolId' }, { id: 'group', h: 'Group', k: 'groupName' }, { id: 'groupId', h: 'Group ID', k: 'groupId' }, { id: 'country', h: 'Country', k: 'country', def: false }, { id: 'course', h: 'Course', k: 'course' }, { id: 'enrolled', h: 'Enrolled', k: 'enrollDate' }, { id: 'last', h: 'Last progress', k: 'lastProgress' }, { id: 'state', h: 'Status', k: 'state', f: function (r) { return h('span', { class: 'tag ' + (r.state === 'Certified' ? 'ok' : r.state === 'Enrolled' ? 'bad' : 'warn') }, r.state); } }, { id: 'certDate', h: 'Certificate date', k: 'certDate', def: false }, { id: 'supervisor', h: 'Supervisor', k: 'supervisor' }];
  /** v1.x: rows per page for every long table. Default 100, remembered in this browser. The backend accepts 10 to 200 rows per request. */
  var PER_OPTS = [25, 50, 100, 200, 500];
  function perOf(st) { if (!st.per) { var v = Number(ls('hubPer')); st.per = PER_OPTS.indexOf(v) >= 0 ? v : 100; } return st.per; }
  function perSel(st, go) {
    var el = h('select', { class: 'viewas', 'aria-label': 'Rows per page', title: 'Rows per page', onchange: function () { st.per = Number(el.value); ls('hubPer', String(st.per)); st.page = 1; go(); } },
      PER_OPTS.map(function (n) { return h('option', { value: n, selected: n === perOf(st) }, n + ' per page'); }));
    return el;
  }
  function pager(state, total, per, redraw) {
    var pages = Math.max(1, Math.ceil(total / per)); return h('div', { class: 'pager' }, h('button', { class: 'btn', disabled: state.page <= 1, onclick: function () { state.page--; redraw(); } }, '‹'), 'Page ' + state.page + ' of ' + pages + ' · ' + num(total) + ' rows', h('button', { class: 'btn', disabled: state.page >= pages, onclick: function () { state.page++; redraw(); } }, '›'), perSel(state, redraw));
  }

  // ---------- pages
  var PAGES = {};
  PAGES.dashboard = function (box) {
    box.appendChild(head(t('dashboard'), 'Partner Success overview · ' + new Date().toDateString(), [h('button', { class: 'btn', onclick: function () { S.cache = {}; S.memo = {}; render(); } }, t('refresh'))]));
    var ph = skeleton(); box.appendChild(ph);
    Promise.all([load('hub', 'hub'), load('requests', 'requests'), load('actions', 'actions')]).then(function (r) {
      ph.remove(); var hub = r[0], sum = hub.summary, reqs = r[1].map(function (x) { if (x.status === 'Certified') x.status = 'Completed'; return x; }), acts = r[2], today = new Date().toISOString().slice(0, 10);
      var open = reqs.filter(function (x) { return ['Completed', 'Rejected', 'Closed'].indexOf(x.status) < 0; }).length, overdue = acts.filter(function (a) { return a.status !== 'Done' && a.dueDate && a.dueDate < today; }).length;
      S.cache.counts = { req: open, overdue: overdue };
      var tot = sum.byPath.reduce(function (a, p) { return { p: a.p + Number(p.people), v: a.v + Number(p.valid) }; }, { p: 0, v: 0 });
      box.appendChild(healthHero(sum, tot, { clients: sum.clients, open: open, reqs: reqs.length, overdue: overdue, acts: acts.length }));
      var sup = sum.bySupervisor.filter(function (x) { return x.path === 'Teacher'; }).sort(function (a, b) { return b.validPct - a.validPct; }).map(function (x) { return { n: x.supervisor, v: Number(x.validPct) }; });
      box.appendChild(h('div', { class: 'grid g2' }, h('div', { class: 'card' }, h('h3', {}, 'Teacher path: valid % by supervisor'), rankList(sup.slice(0, 10), pct, 1, pickSup)),
        h('div', { class: 'card' }, h('h3', {}, 'Quick links'), h('div', { class: 'links' }, hub.links.filter(linkOk).length ? hub.links.filter(linkOk).map(function (l) { var internal = String(l.url).charAt(0) === '#'; return h('a', { href: l.url, target: internal ? null : '_blank', rel: 'noopener' }, h('b', {}, l.title), h('div', { class: 'sub', style: 'margin:2px 0 0' }, l.group)); }) : h('div', { class: 'empty' }, 'No links configured')))));
      shellRefreshBadges();
    }).catch(fail(box, ph));
  };
  var PCOL = { Teacher: 'var(--p-teacher)', Admin: 'var(--p-admin)', School: 'var(--p-school)', Other: 'var(--p-other)' };
  /** The one expressive element: a ring where each path is an arc sized by people; solid = valid, faded = expired. */
  function healthHero(sum, tot, c) {
    var ns = 'http://www.w3.org/2000/svg', rows = PATHS.map(function (p) { return sum.byPath.filter(function (x) { return x.path === p; })[0]; }).map(function (r, i) { return r ? { p: PATHS[i], people: Number(r.people) || 0, valid: Number(r.valid) || 0, expired: Number(r.expired) || 0 } : null; }).filter(Boolean);
    var total = rows.reduce(function (a, r) { return a + r.people; }, 0) || 1, svg = document.createElementNS(ns, 'svg'), segs = [], rowEls = {}, start = 0, GAP = 1;
    svg.setAttribute('viewBox', '0 0 36 36'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Certificates by path, valid and expired');
    function circ(color, op, p) { var e = document.createElementNS(ns, 'circle'); e.setAttribute('cx', 18); e.setAttribute('cy', 18); e.setAttribute('r', 15.9155); e.setAttribute('pathLength', 100); e.setAttribute('stroke', color); if (op) e.setAttribute('stroke-opacity', op); e.style.strokeDasharray = '0 100'; if (p) { e.setAttribute('class', 'seg'); e.dataset.p = p; } return e; }
    var trk = circ('var(--line)'); trk.setAttribute('class', 'trk'); trk.style.strokeDasharray = '100 0'; svg.appendChild(trk);
    var big = h('div', { class: 'big' }), lbl = h('div', { class: 'lbl' }), donut = h('div', { class: 'donut' }, svg, h('div', { class: 'mid' }, big, lbl));
    var overall = tot.p ? tot.v / tot.p : 0;
    function setMid(r) { if (r) { countUp(big, pct(r.people ? r.valid / r.people : 0)); lbl.textContent = r.p + ' valid'; } else { countUp(big, tot.p ? pct(overall) : '-'); lbl.textContent = 'valid across all paths'; } }
    function focus(p) { donut.classList.toggle('hov', !!p); segs.forEach(function (e) { e.classList.toggle('on', e.dataset.p === p); }); Object.keys(rowEls).forEach(function (k) { rowEls[k].classList.toggle('on', k === p); }); setMid(rows.filter(function (r) { return r.p === p; })[0]); }
    var go = function (p) { S.pathTab = p; location.hash = '#/academies/performance'; };
    var plan = [];
    rows.forEach(function (r) {
      var len = Math.max(0, r.people / total * 100 - GAP), v = len * (r.people ? r.valid / r.people : 0), x = len - v, col = PCOL[r.p];
      var a = circ(col, 0, r.p), b = circ(col, .3, r.p); a.style.strokeDashoffset = -start; b.style.strokeDashoffset = -(start + v);
      svg.appendChild(b); svg.appendChild(a); segs.push(a, b); plan.push([a, v], [b, x]); start += len + GAP;
    });
    segs.forEach(function (e) { e.addEventListener('mouseenter', function () { focus(e.dataset.p); }); e.addEventListener('mouseleave', function () { focus(null); }); e.addEventListener('click', function () { go(e.dataset.p); }); });
    requestAnimationFrame(function () { requestAnimationFrame(function () { plan.forEach(function (x) { x[0].style.strokeDasharray = x[1] + ' ' + (100 - x[1]); }); }); });
    var legend = h('div', { class: 'hlegend' }, rows.map(function (r) {
      var frac = r.people ? r.valid / r.people : 0, el = h('button', { class: 'hrow', type: 'button', title: 'Open ' + r.p + ' details', onclick: function () { go(r.p); } },
        h('i', { style: 'background:' + PCOL[r.p] }), h('span', { class: 'nm' }, r.p), h('span', { class: 'pc' }, pct(frac)),
        h('span', { class: 'ds' }, h('span', {}, num(r.valid) + ' valid'), h('span', {}, num(r.expired) + ' expired')), h('span', { class: 'mb' }, h('b', { style: 'width:0' })));
      el.addEventListener('mouseenter', function () { focus(r.p); }); el.addEventListener('mouseleave', function () { focus(null); }); el.addEventListener('focus', function () { focus(r.p); }); el.addEventListener('blur', function () { focus(null); });
      rowEls[r.p] = el; setTimeout(function () { el.querySelector('.mb b').style.width = frac * 100 + '%'; }, 60); return el;
    }));
    setMid(null);
    function trow(n, title, sub, href, cls) { return h('a', { class: 'trow ' + (cls || ''), href: href }, h('span', { class: 'n' }, num(n)), h('span', { class: 't' }, h('b', {}, title), h('small', {}, sub)), h('span', { class: 'go' }, '→')); }
    var health = h('div', { class: 'card panel' }, h('div', { class: 'hd' }, h('div', {}, h('h3', {}, 'Certificate health'), h('div', { class: 'sub', style: 'margin:2px 0 0' }, 'Newest certificate per person, valid for 3 years. Arc length is the number of people on each path.'))),
      rows.length ? h('div', { class: 'hbody' }, donut, h('div', {}, legend, h('div', { class: 'keyline' }, h('span', {}, h('i'), 'Valid (solid arc)'), h('span', {}, h('i', { class: 'x' }), 'Expired (faded arc)')))) : h('div', { class: 'empty' }, 'No certificate data yet. An admin needs to run the pipeline.'));
    var today = h('div', { class: 'card today' }, h('h3', {}, 'Needs attention'),
      vis('actions') && trow(c.overdue, 'Overdue actions', c.acts + (c.acts === 1 ? ' action in total' : ' actions in total'), '#/actions', c.overdue ? 'alert' : 'zero'), vis('requests') && trow(c.open, 'Open training requests', c.reqs + (c.reqs === 1 ? ' request in total' : ' requests in total'), '#/requests', c.open ? '' : 'zero'), vis('clients') && trow(c.clients, 'Clients in scope', 'Projects from the CRM', '#/clients', ''));
    return h('div', { class: 'hero' }, health, (vis('actions') || vis('requests') || vis('clients')) ? today : null);
  }
  function shellRefreshBadges() { /* badges refresh on next render */ }
  function fail(box, ph) { return function (e) { if (ph) ph.remove(); box.appendChild(h('div', { class: 'card' }, h('b', {}, 'Could not load data'), h('p', { class: 'sub' }, e.message))); }; }

  PAGES.platforms = function (box) {
    box.appendChild(head(t('platforms'), 'Accreditation paths are reported separately. eLearning and Enrichment connect later.', [h('button', { class: 'btn', onclick: function () { S.cache.hub = null; S.cache.summary = null; render(); } }, t('refresh'))]));
    var ph = skeleton(); box.appendChild(ph);
    load('summary', 'summary').then(function (sum) {
      ph.remove(); var cur = S.pathTab || 'Teacher'; var area = h('div');
      var tabs = h('div', { class: 'tabs' }, PATHS.map(function (p) { return h('button', { class: cur === p ? 'on' : '', onclick: function () { S.pathTab = p; render(); } }, p); }));
      box.appendChild(tabs); box.appendChild(area);
      var r0 = sum.byPath.filter(function (x) { return x.path === cur; })[0];
      area.appendChild(h('div', { class: 'grid g4 strip' }, kpi('People with certificate', r0 ? num(r0.people) : '-', PATH_NOTE[cur]), kpi('Valid', r0 ? num(r0.valid) : '-', r0 ? pct(r0.validPct) : ''), kpi('Expired', r0 ? num(r0.expired) : '-', 'older than 3 years'), kpi('As of', r0 ? r0.asOf : '-', 'newest certificate per person in this path')));
      var rows = sum.bySupervisor.filter(function (x) { return x.path === cur; }).sort(function (a, b) { return b.validPct - a.validPct; });
      area.appendChild(h('div', { class: 'grid g2' }, h('div', { class: 'card' }, h('h3', {}, cur + ': valid % by supervisor'), rankList(rows.map(function (x) { return { n: x.supervisor, v: Number(x.validPct) }; }), pct, 1, pickSup)),
        h('div', { class: 'card' }, h('h3', {}, cur + ': valid vs expired'), rows.length ? rows.map(function (x) { var tot = Number(x.valid) + Number(x.expired) || 1; return h('div', { style: 'margin-bottom:10px' }, h('div', { style: 'display:flex;justify-content:space-between' }, h('span', {}, x.supervisor), h('span', { class: 'sub', style: 'margin:0' }, num(x.valid) + ' / ' + num(x.expired))), h('div', { class: 'bar2' }, h('div', { class: 'ok', style: 'width:' + (Number(x.valid) / tot * 100) + '%' }), h('div', { class: 'bad', style: 'width:' + (Number(x.expired) / tot * 100) + '%' }))); }) : h('div', { class: 'empty' }, 'No data yet'))));
      if (cur === 'School') area.appendChild(kpiCard(sum.kpi));
            box.appendChild(h('div', { class: 'grid g2' }, ['elearning', 'enrichment'].map(function (k) { return h('div', { class: 'card' }, h('h3', {}, PLAT[k] + ' platform'), h('p', { class: 'sub' }, 'Enrollments, certified share, months, supervisors and courses.'), h('a', { class: 'btn', href: '#/academies/' + k }, 'Open ' + PLAT[k])); })));
    }).catch(fail(box, ph));
  };
  function kpiCard(rows) {
    return h('div', { class: 'card', style: 'margin-bottom:14px' }, h('h3', {}, 'School accreditation KPI (5% weight)'), h('p', { class: 'sub' }, 'Targets: 15% of schools reach L1 Silver, 7% L2 Gold, 2% L3 Diamond.'),
      table([{ h: 'Supervisor', k: 'supervisor' }, { h: 'Schools', f: function (r) { return num(r.schools); } }, { h: 'L1 Silver', f: function (r) { return r.L1 + ' (' + pct(r.L1pct) + ')'; } }, { h: 'L2 Gold', f: function (r) { return r.L2 + ' (' + pct(r.L2pct) + ')'; } }, { h: 'L3 Diamond', f: function (r) { return r.L3 + ' (' + pct(r.L3pct) + ')'; } }, { h: 'Schools still needed', f: function (r) { var n = Number(r.schools) || 0, g = function (t, c) { return Math.max(0, Math.ceil(n * t - 1e-9) - (Number(c) || 0)); }; return 'Silver ' + g(0.15, r.L1) + ', Gold ' + g(0.07, r.L2) + ', Diamond ' + g(0.02, r.L3); } }, { h: 'KPI score', f: function (r) { var s = Number(r.score5pct) * 100; return h('span', { class: 'tag ' + (s >= 4.99 ? 'ok' : s > 0 ? 'warn' : 'bad') }, s.toFixed(2) + '% of 5%'); } }], rows.slice().sort(function (a, b) { return b.score5pct - a.score5pct; })));
  }

  // ---------- v2.3: Excel export (small built-in .xlsx writer, no outside library)
  var CRCT = null;
  function crc32(b) { if (!CRCT) { CRCT = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRCT[n] = c >>> 0; } } var x = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) x = CRCT[(x ^ b[i]) & 255] ^ (x >>> 8); return (x ^ 0xFFFFFFFF) >>> 0; }
  function u16(n) { return [n & 255, (n >> 8) & 255]; }
  function u32(n) { return [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255]; }
  function zipStore(files) {
    var enc = new TextEncoder(), parts = [], cen = [], off = 0;
    files.forEach(function (f) {
      var nm = enc.encode(f.name), d = enc.encode(f.text), crc = crc32(d);
      var lh = new Uint8Array([].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(d.length), u32(d.length), u16(nm.length), u16(0)));
      var ch = new Uint8Array([].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(d.length), u32(d.length), u16(nm.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off)));
      parts.push(lh, nm, d); cen.push(ch, nm); off += lh.length + nm.length + d.length;
    });
    var cs = 0; cen.forEach(function (p) { cs += p.length; });
    var end = new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(cs), u32(off), u16(0)));
    return new Blob(parts.concat(cen, [end]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  function xmlEsc(v) { return String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function colName(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function xlsx(rows, name) {
    if (!rows || !rows.length) { toast('Nothing to export', true); return; }
    var keys = Object.keys(rows[0]), widths = keys.map(function (k) { var w = String(k).length; for (var i = 0; i < Math.min(rows.length, 200); i++) w = Math.max(w, String(rows[i][k] == null ? '' : rows[i][k]).length); return Math.min(Math.max(w + 2, 8), 45); });
    function cell(r, c, v, head) {
      var ref = colName(c) + r, st = head ? ' s="1"' : '';
      if (typeof v === 'number' && isFinite(v)) return '<c r="' + ref + '"' + st + '><v>' + v + '</v></c>';
      if (v == null || v === '') return '<c r="' + ref + '"' + st + '/>';
      return '<c r="' + ref + '"' + st + ' t="inlineStr"><is><t xml:space="preserve">' + xmlEsc(v) + '</t></is></c>';
    }
    var body = ['<row r="1">' + keys.map(function (k, c) { return cell(1, c, k, true); }).join('') + '</row>'];
    rows.forEach(function (row, i) { body.push('<row r="' + (i + 2) + '">' + keys.map(function (k, c) { return cell(i + 2, c, row[k], false); }).join('') + '</row>'); });
    var sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' + widths.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('') + '</cols><sheetData>' + body.join('') + '</sheetData></worksheet>';
    var sn = xmlEsc(String(name).replace(/[\\\/?*\[\]:]/g, ' ').slice(0, 31) || 'Data');
    var files = [
      { name: '[Content_Types].xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
      { name: '_rels/.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: 'xl/workbook.xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="' + sn + '" sheetId="1" r:id="rId1"/></sheets></workbook>' },
      { name: 'xl/_rels/workbook.xml.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { name: 'xl/styles.xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>' },
      { name: 'xl/worksheets/sheet1.xml', text: sheet }
    ];
    var a = document.createElement('a'); a.href = URL.createObjectURL(zipStore(files)); a.download = name + '-' + new Date().toISOString().slice(0, 10) + '.xlsx'; document.body.appendChild(a); a.click(); a.remove();
  }
  function dlButtons(getRows, name) { return h('span', { style: 'display:inline-flex;gap:6px' }, h('button', { class: 'btn', onclick: function () { csv(getRows(), name); } }, 'CSV'), h('button', { class: 'btn', onclick: function () { xlsx(getRows(), name); } }, 'Excel')); }

  // ---------- v2.3: eLearning and Enrichment platform pages with filters (group level facts, no learner list)
  var PLAT = { elearning: 'eLearning', enrichment: 'Enrichment' };
  var STATES = [['certified', 'Certified', 'var(--ok)'], ['passed', 'Passed, no certificate yet', 'var(--primary)'], ['in_progress', 'In progress', 'var(--warn)'], ['inactive', 'Inactive 6+ months', 'var(--bad)'], ['not_started', 'Not started', 'var(--p-other)']];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function sum5(r) { return r.certified + r.passed + r.in_progress + r.inactive + r.not_started; }
  function addTo(o, r) { STATES.forEach(function (s) { o[s[0]] = (o[s[0]] || 0) + r[s[0]]; }); return o; }
  function monthLabel(ym) { return (MONTHS[Number(ym.slice(5, 7)) - 1] || ym) + ' ' + ym.slice(0, 4); }
  function platData(P, nm) {
    var fact = (P.fact || []).filter(function (r) { return r[0] === nm && r[1] !== 'All'; }).map(function (r) { return { ay: r[1] }; });
    var groups = (P.groups || []).filter(function (r) { return r[0] === nm; }).map(function (r) { return { ay: String(r[1]), gid: String(r[2]), users: +r[6], schools: +r[7] }; });
    var courses = (P.courses || []).filter(function (r) { return r[0] === nm; }).map(function (r) { return { ay: String(r[1]), course: r[2], category: r[3], certified: +r[4], passed: +r[5], in_progress: +r[6], inactive: +r[7], not_started: +r[8], enrollments: +r[9], users: +r[10] }; });
    var totals = (P.totals || []).filter(function (r) { return r.platform === nm; });
    return { fact: fact, groups: groups, courses: courses, totals: totals };
  }
  function stackBar(o) {
    var tot = sum5(o) || 1;
    return h('div', {}, h('div', { class: 'stk' }, STATES.map(function (s) { return h('i', { style: 'width:' + (o[s[0]] / tot * 100) + '%;background:' + s[2], title: s[1] + ': ' + num(o[s[0]]) }); })),
      h('div', { class: 'stkl' }, STATES.map(function (s) { return h('span', {}, h('i', { style: 'background:' + s[2] }), s[1] + ' ', h('b', {}, num(o[s[0]])), ' (' + pct(o[s[0]] / tot) + ')'); })));
  }
  function monthChart(rows) {
    var by = {}; rows.forEach(function (r) { var m = by[r.ym] = by[r.ym] || { n: 0, c: 0 }; m.n += sum5(r); m.c += r.certified; });
    var keys = Object.keys(by).sort(); if (!keys.length) return h('div', { class: 'empty' }, 'No enrollments for this selection.');
    var max = Math.max.apply(null, keys.map(function (k) { return by[k].n; })) || 1, multiYear = keys[0].slice(0, 4) !== keys[keys.length - 1].slice(0, 4);
    return h('div', { class: 'mch' }, keys.map(function (k) {
      var m = by[k], lab = MONTHS[Number(k.slice(5, 7)) - 1] || k;
      return h('div', { class: 'mc', title: monthLabel(k) + ': ' + num(m.n) + ' enrollments, ' + num(m.c) + ' certified' }, h('span', { class: 'mv' }, num(m.n)), h('div', { class: 'mbar', style: 'height:' + Math.max(2, m.n / max * 100) + '%' }, h('b', { style: 'height:' + (m.n ? m.c / m.n * 100 : 0) + '%' })), h('span', { class: 'ml' }, multiYear ? lab + " '" + k.slice(2, 4) : lab));
    }));
  }
  function groupRows(rows, keyFn, labelFn) {
    var m = {}; rows.forEach(function (r) { var k = keyFn(r); m[k] = addTo(m[k] || { name: labelFn ? labelFn(r) : k, key: k }, r); });
    return Object.keys(m).map(function (k) { var o = m[k]; o.enrollments = sum5(o); o.rate = o.enrollments ? o.certified / o.enrollments : 0; return o; }).sort(function (a, b) { return b.enrollments - a.enrollments; });
  }
  function platformPage(box, key) {
    var nm = PLAT[key]; S.plat = S.plat || {}; var ps = S.plat[key] = S.plat[key] || { ay: '', f: {} };
    box.appendChild(head(t('academies') + ' · ' + nm, 'Enrollment summary for the ' + nm + ' platform. It comes from the weekly export. The tables show groups, and the Schools table appears when the selection has up to 40 groups.', [h('button', { class: 'btn', onclick: function () { Object.keys(S.cache).forEach(function (k) { if (k === 'perf' || k.indexOf('pf:') === 0) S.cache[k] = null; }); render(); } }, t('refresh'))]));
    var ph = skeleton(); box.appendChild(ph);
    load('perf', 'perf').then(function (P) {
      var D = platData(P, nm), isSup = !P.totals || !P.totals.length;
      var years = Object.keys(D.fact.reduce(function (a, r) { a[r.ay] = 1; return a; }, {})).sort().reverse();
      if (!years.length) { ph.remove(); box.appendChild(h('div', { class: 'card' }, h('div', { class: 'empty' }, 'No ' + nm + ' data has been loaded into the hub yet. An admin needs to run the summary build first.'))); return; }
      var ay = ps.ay && (ps.ay === 'All' || years.indexOf(ps.ay) >= 0) ? ps.ay : years[0];
      return load('pf:' + nm + ':' + ay, 'platfact', { platform: nm, ay: ay }).then(function (F) {
        var allP = ay === 'All' ? Promise.resolve(F) : load('pf:' + nm + ':All', 'platfact', { platform: nm, ay: 'All' }).catch(function () { return null; });
        return allP.then(function (FA) { ph.remove(); draw(P, D, F, isSup, years, ay, FA); });
      });
    }).catch(fail(box, ph));
    function draw(P, D, F, isSup, years, ay, FA) {
      var f = ps.f, rows = F.rows.map(function (r) { return { ay: r[0], ym: r[1], gid: r[2], role: r[3], certified: r[4], passed: r[5], in_progress: r[6], inactive: r[7], not_started: r[8] }; });
      function gi(gid) { return F.groups[gid] || ['Group ' + gid, '', 'Unmapped']; }
      var months = Object.keys(rows.reduce(function (a, r) { a[r.ym] = 1; return a; }, {})).sort(), roles = Object.keys(rows.reduce(function (a, r) { a[r.role] = 1; return a; }, {})).sort();
      var countries = Object.keys(F.groups).reduce(function (a, k) { var c = F.groups[k][1]; if (c && a.indexOf(c) < 0) a.push(c); return a; }, []).sort(), sups = Object.keys(F.groups).reduce(function (a, k) { var c = F.groups[k][2]; if (c && a.indexOf(c) < 0) a.push(c); return a; }, []).sort();
      var sel = h('select', { class: 'viewas', 'aria-label': 'Academic year', onchange: function () { ps.ay = sel.value; f.from = f.to = ''; render(); } }, years.map(function (y) { return h('option', { value: y, selected: y === ay }, y + (y === years[0] ? ' (current)' : '')); }).concat([h('option', { value: 'All', selected: ay === 'All' }, 'All years')]));
      var area = h('div'), asOf = F.aggTo || (P.aggTo && P.aggTo[nm]) || P.aggAsOf || '';
      function monthSel(k, label) { var el = h('select', { onchange: function () { f[k] = el.value; paint(); } }, h('option', { value: '' }, k === 'from' ? 'First month' : 'Latest month'), months.map(function (m) { return h('option', { value: m, selected: f[k] === m }, monthLabel(m)); })); return h('label', { class: 'ff' }, h('span', {}, label), el); }
      var gq = h('input', { type: 'text', placeholder: 'Group name or ID', value: f.q || '', oninput: function () { f.q = gq.value; clearTimeout(gq._t); gq._t = setTimeout(paint, 250); } });
      function build() {
        return h('div', { class: 'card fgrid', style: 'margin-bottom:14px' }, h('label', { class: 'ff' }, h('span', {}, 'Academic year'), sel), monthSel('from', 'From month'), monthSel('to', 'To month'),
          multiSel(ps, 'country', 'Country', countries, 'All countries', paint), multiSel(ps, 'supervisor', 'Supervisor', sups, 'All supervisors', paint), multiSel(ps, 'role', 'Role', roles, 'All roles', paint), h('label', { class: 'ff' }, h('span', {}, 'Group'), gq),
          h('div', { class: 'ff', style: 'align-self:end;display:flex;gap:8px;align-items:center' }, h('button', { class: 'btn', onclick: function () { ps.f = f = { country: [], supervisor: [], role: [] }; filt.replaceChildren(build()); paint(); } }, 'Reset filters'), asOf ? h('span', { class: 'sub', style: 'margin:0' }, 'Data to ' + asOf) : null));
      }
      var filt = h('div'); filt.appendChild(build()); box.appendChild(filt); box.appendChild(area);
      function active() { return !!(f.from || f.to || (f.country && f.country.length) || (f.supervisor && f.supervisor.length) || (f.role && f.role.length) || (f.q && f.q.trim())); }
      function paint() {
        var q = (f.q || '').trim().toLowerCase();
        var list = rows.filter(function (r) { var g = gi(r.gid); return (!f.from || r.ym >= f.from) && (!f.to || r.ym <= f.to) && mi(f.country, g[1]) && mi(f.supervisor, g[2]) && mi(f.role, r.role) && (!q || (g[0] + ' ' + r.gid).toLowerCase().indexOf(q) >= 0); });
        var all = list.reduce(addTo, {}), n = sum5(all), gset = {}; list.forEach(function (r) { gset[r.gid] = 1; });
        var tot = D.totals.filter(function (r) { return String(r.ay) === ay; })[0], grp = D.groups.filter(function (r) { return r.ay === ay; }), canUsers = !f.from && !f.to && !(f.role && f.role.length);
        var users = null, schools = null;
        if (canUsers) { var bygid = {}; grp.forEach(function (r) { bygid[r.gid] = r; }); users = 0; schools = 0; Object.keys(gset).forEach(function (g) { if (bygid[g]) { users += bygid[g].users; schools += bygid[g].schools; } }); if (!active() && tot) { users = Number(tot.users); schools = Number(tot.schools); } }
        var crs = D.courses.filter(function (r) { return r.ay === ay; });
        var det = function () { return list.map(function (r) { var g = gi(r.gid); return { 'Academic year': r.ay, Month: r.ym, 'Group ID': r.gid, Group: g[0], Country: g[1], Supervisor: g[2], Role: r.role, Enrollments: sum5(r), Certified: r.certified, Passed: r.passed, 'In progress': r.in_progress, Inactive: r.inactive, 'Not started': r.not_started }; }); };
        var parts = [];
        parts.push(h('div', { class: 'grid g4 strip' }, kpi('Enrollments', num(n), (ay === 'All' ? 'all years' : ay) + (active() ? ', filtered' : '')), kpi(isSup ? 'Users in your groups' : 'Unique users', users === null ? '-' : num(users), users === null ? 'not available with month or role filters' : (active() ? 'users in the selected groups' : 'counted by email')),
          kpi('Certified', num(all.certified || 0), pct(n ? (all.certified || 0) / n : 0) + ' of enrollments'), kpi('Groups', num(Object.keys(gset).length), schools === null ? '' : num(schools) + ' schools')));
        if (FA) parts.push(platPeriods(FA, f, q, asOf));
        parts.push(platTrend(list, all, n, ps, paint));
        parts.push(h('div', { style: 'display:flex;justify-content:flex-end;margin:10px 0' }, h('span', { style: 'display:inline-flex;gap:8px;align-items:center' }, h('span', { class: 'sub', style: 'margin:0' }, 'Export filtered data by month, group and role'), dlButtons(det, key + '-filtered'))));
        parts.push(h('div', { class: 'grid g2' }, h('div', { class: 'card' }, h('h3', {}, 'Where enrollments stand'), stackBar(all), h('p', { class: 'sub', style: 'margin-top:12px' }, 'Certified means at least one certificate on that enrollment. Inactive means no progress for 6 months before the data date.')),
          h('div', { class: 'card' }, h('h3', {}, 'Enrollments by month'), monthChart(list), h('p', { class: 'sub', style: 'margin-top:8px' }, 'Darker part of each bar is certified.'))));
        var cols = function (first) { return [{ h: first, k: 'name' }, { h: 'Enrollments', f: function (r) { return num(r.enrollments); } }, { h: 'Certified', f: function (r) { return num(r.certified); } }, { h: 'Certified %', f: function (r) { return pct(r.rate); } }, { h: 'Passed', f: function (r) { return num(r.passed); } }, { h: 'In progress', f: function (r) { return num(r.in_progress); } }, { h: 'Inactive', f: function (r) { return num(r.inactive); } }, { h: 'Not started', f: function (r) { return num(r.not_started); } }]; };
        function flat(rs, first, uf) { return function () { return rs.map(function (r) { var o = {}; o[first] = r.name; if (uf) o.Users = uf(r); o.Enrollments = r.enrollments; o.Certified = r.certified; o.Passed = r.passed; o['In progress'] = r.in_progress; o.Inactive = r.inactive; o['Not started'] = r.not_started; return o; }); }; }
        function rowsNote(n) { return h('p', { class: 'sub', style: 'margin:8px 0 0;text-align:right' }, num(n) + (n === 1 ? ' row' : ' rows')); }
        function card(title, rs, first, fname, extra, uf, note) { return h('div', { class: 'card', style: 'margin-top:14px' }, h('div', { class: 'hd', style: 'display:flex;justify-content:space-between;align-items:center' }, h('h3', {}, title), dlButtons(flat(rs, first, uf), fname)), note ? h('p', { class: 'sub', style: 'margin:0 0 8px' }, note) : null, table(extra || cols(first), rs), rowsNote(rs.length)); }
        var sup = groupRows(list, function (r) { return gi(r.gid)[2]; }), rol = groupRows(list, function (r) { return r.role; }), cty = groupRows(list, function (r) { return gi(r.gid)[1] || 'Unknown'; }), grs = groupRows(list, function (r) { return r.gid; }, function (r) { return gi(r.gid)[0]; });
        /* v3.34 front end: Users column in the Supervisor and Group tables (needs no month or role filter, the weekly summary keeps users per group for the whole year) */
        var ubyg = {}; grp.forEach(function (r) { ubyg[r.gid] = r.users; });
        var supU = {}; Object.keys(gset).forEach(function (g) { var sn = gi(g)[2]; supU[sn] = (supU[sn] || 0) + (ubyg[g] || 0); });
        var ufSup = canUsers ? function (r) { return supU[r.key] || 0; } : null, ufGrp = canUsers ? function (r) { return ubyg[r.key] || 0; } : null;
        var scols = cols('Supervisor'), ucol = function (fn) { return { h: 'Users', f: function (r) { return num(fn(r)); }, v: fn }; };
        if (ufSup) scols.splice(1, 0, ucol(ufSup));
        parts.push(card('By supervisor', sup, 'Supervisor', key + '-by-supervisor', scols, ufSup, ufSup ? 'Users add up the groups of each supervisor. A person enrolled through two groups would count twice.' : 'Users appear when no month or role filter is set.'));
        parts.push(card('By country', cty, 'Country', key + '-by-country'));
        parts.push(card('By role', rol, 'Role', key + '-by-role'));
        var gcols = cols('Group'); gcols.splice(1, 0, { h: 'Country', f: function (r) { return gi(r.key)[1]; } }, { h: 'Supervisor', f: function (r) { return gi(r.key)[2]; } }); if (ufGrp) gcols.splice(3, 0, ucol(ufGrp));
        parts.push(card('School groups', grs, 'Group', key + '-by-group', gcols, ufGrp));
        var sbox = h('div', { style: 'margin-top:14px' }); parts.push(sbox);
        if (!active() && crs.length) parts.push(h('div', { class: 'card', style: 'margin-top:14px' }, h('div', { class: 'hd', style: 'display:flex;justify-content:space-between;align-items:center' }, h('h3', {}, 'Courses'), dlButtons(function () { return crs.map(function (r) { return { Course: r.course, Category: r.category, Enrollments: r.enrollments, Users: r.users, Certified: r.certified, Passed: r.passed, 'In progress': r.in_progress, Inactive: r.inactive, 'Not started': r.not_started }; }); }, key + '-courses')),
          table([{ h: 'Course', k: 'course' }, { h: 'Category', k: 'category' }, { h: 'Enrollments', f: function (r) { return num(r.enrollments); } }, { h: 'Users', f: function (r) { return num(r.users); } }, { h: 'Certified', f: function (r) { return num(r.certified); } }, { h: 'Certified %', f: function (r) { return pct(r.enrollments ? r.certified / r.enrollments : 0); } }, { h: 'In progress', f: function (r) { return num(r.in_progress); } }, { h: 'Not started', f: function (r) { return num(r.not_started); } }], crs.slice().sort(function (a, b) { return b.enrollments - a.enrollments; })), rowsNote(crs.length)));
        else if (active()) parts.push(h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', {}, 'Courses'), h('p', { class: 'sub' }, 'The weekly summary does not split courses by group, month or role, so the course table shows only when no filter is set. Reset the filters to see it.')));
        area.replaceChildren.apply(area, parts);
        schoolsCard(sbox, Object.keys(gset).sort(), list, grs);
        /** v3.31: schools inside the selected groups (the backend serves up to 40 groups per request and keeps the current academic year only) */
        function schoolsCard(sb, gids, lst, grs) {
          var token = sb._t = {}, title = h('h3', {}, 'Schools');
          function note(msg) { sb.replaceChildren(h('div', { class: 'card' }, title, h('p', { class: 'sub' }, msg))); }
          if (ay === 'All') return note('School figures are kept for the current academic year only. Pick the current year above to see schools.');
          if (!gids.length) return;
          var total = gids.length, capped = total > 40;
          if (capped) gids = grs.slice().sort(function (a, b) { return b.enrollments - a.enrollments; }).slice(0, 40).map(function (r) { return String(r.key); });
          note('Loading schools...');
          load('sf:' + nm + ':' + ay + ':' + gids.join(','), 'schoolfact', { platform: nm, ay: ay, gids: gids }).then(function (SF) {
            if (sb._t !== token) return;
            var sq = '', box2 = h('div');
            var srows = SF.rows.map(function (r) { return { ym: r[0], sid: String(r[1]), gid: String(r[2]), role: r[3], certified: r[4], passed: r[5], in_progress: r[6], inactive: r[7], not_started: r[8] }; }).filter(function (r) { return (!f.from || r.ym >= f.from) && (!f.to || r.ym <= f.to) && mi(f.role, r.role); });
            if (!srows.length) return note('No school level data for this selection. Schools are filled when the weekly build runs for this platform (current academic year only).');
            var noMonthRole = !f.from && !f.to && !(f.role && f.role.length);
            function sname(r) { return (SF.schools[r.key] || ['School ' + r.key])[0]; }
            function draw2() {
              var qq = sq.trim().toLowerCase(), rs = groupRows(srows, function (r) { return r.sid; }, function (r) { return (SF.schools[r.sid] || ['School ' + r.sid])[0]; }).filter(function (r) { return !qq || r.name.toLowerCase().indexOf(qq) >= 0; });
              var sg = {}; srows.forEach(function (r) { sg[r.sid] = r.gid; });
              var cs = cols('School'); cs.splice(1, 0, { h: 'Group', f: function (r) { return gi(sg[r.key])[0]; } }, { h: 'Country', f: function (r) { return (SF.schools[r.key] || [])[2] || ''; } });
              if (noMonthRole) cs.splice(1, 0, { h: 'Users', f: function (r) { return num((SF.users || {})[r.key] || 0); } });
              var flatS = function () { return rs.map(function (r) { var o = { School: r.name, 'School ID': r.key }; if (noMonthRole) o.Users = (SF.users || {})[r.key] || 0; o.Group = gi(sg[r.key])[0]; o.Country = (SF.schools[r.key] || [])[2] || ''; o.Enrollments = r.enrollments; o.Certified = r.certified; o.Passed = r.passed; o['In progress'] = r.in_progress; o.Inactive = r.inactive; o['Not started'] = r.not_started; return o; }); };
              box2.replaceChildren(h('p', { class: 'sub', style: 'margin:0 0 8px' }, (capped ? 'Top schools: ' : '') + num(rs.length) + ' schools in ' + (capped ? 'the ' + num(gids.length) + ' largest groups by enrollments (of ' + num(total) + ' matching). Narrow with the Supervisor, Country or Group filter to see the others. ' : num(gids.length) + ' groups. ') + 'Enrollments follow the month and role filters above.' + (noMonthRole ? '' : ' Users are shown when no month or role filter is set.')), table(cs, rs), rowsNote(rs.length));
              return flatS;
            }
            var flatRef = draw2(), q2 = h('input', { type: 'text', placeholder: 'School name', oninput: function () { sq = q2.value; clearTimeout(q2._t); q2._t = setTimeout(function () { flatRef = draw2(); }, 200); } });
            sb.replaceChildren(h('div', { class: 'card' }, h('div', { class: 'hd', style: 'display:flex;justify-content:space-between;align-items:center;gap:10px' }, title, h('label', { class: 'ff', style: 'margin:0;flex:0 1 240px' }, q2), dlButtons(function () { return flatRef(); }, key + '-by-school')), box2));
          }).catch(function (e) { if (sb._t === token) note('Schools could not be loaded: ' + (e.message || e)); });
        }
      }
      if (!f.country) { f.country = []; f.supervisor = []; f.role = []; }
      paint();
    }
  }

  /** MTD, QTD, YTD enrollments for a platform. Month level data, so the current month is counted up to the last export. */
  function platPeriods(FA, f, q, asOf) {
    var rows = FA.rows.map(function (r) { return { ym: r[1], gid: r[2], role: r[3], certified: r[4], passed: r[5], in_progress: r[6], inactive: r[7], not_started: r[8] }; });
    function gi2(gid) { return FA.groups[gid] || ['Group ' + gid, '', 'Unmapped']; }
    var list = rows.filter(function (r) { var g = gi2(r.gid); return mi(f.country, g[1]) && mi(f.supervisor, g[2]) && mi(f.role, r.role) && (!q || (g[0] + ' ' + r.gid).toLowerCase().indexOf(q) >= 0); });
    var ref = /^\d{4}-\d{2}/.test(asOf || '') ? asOf.slice(0, 7) : list.reduce(function (a, r) { return r.ym > a ? r.ym : a; }, '0000-00');
    if (!/^\d{4}-\d{2}$/.test(ref)) return h('div');
    var y = ref.slice(0, 4), m = Number(ref.slice(5, 7)), qs = y + '-' + ('0' + (Math.floor((m - 1) / 3) * 3 + 1)).slice(-2);
    function agg(from) { var a = { n: 0, c: 0 }; list.forEach(function (r) { if (r.ym >= from && r.ym <= ref) { a.n += sum5(r); a.c += r.certified; } }); return a; }
    var mt = agg(ref), qt = agg(qs), yt = agg(y + '-01'), lab = function (a) { return num(a.c) + ' certified (' + pct(a.n ? a.c / a.n : 0) + ')'; };
    return h('div', { class: 'trper', style: 'margin-top:12px' }, h('div', { class: 'grid g3 strip' }, kpi('Enrollments, month to date (' + monthLabel(ref) + ')', mt.n, lab(mt)), kpi('Enrollments, quarter to date (Q' + (Math.floor((m - 1) / 3) + 1) + ' ' + y + ')', qt.n, lab(qt)), kpi('Enrollments, year to date (' + y + ')', yt.n, lab(yt))),
      h('p', { class: 'sub trnote', style: 'margin:4px 2px 0' }, 'Calendar periods up to ' + (asOf || monthLabel(ref)) + ' (the last weekly export). Month level data, so there is no same-day comparison with last year. Cards follow the country, supervisor, role and group filters, not the month filter.'));
  }
  /** Enrollment trend by month (per month or running total) and the progress funnel for the current selection. */
  function platTrend(list, all, n, ps, repaint) {
    var by = {}; list.forEach(function (r) { var o = by[r.ym] = by[r.ym] || { m: r.ym, n: 0, c: 0, idle: 0 }; o.n += sum5(r); o.c += r.certified; o.idle += r.inactive + r.not_started; });
    var ms = trFill(Object.keys(by).map(function (k) { return by[k]; })), labels = ms.map(function (x) { return x.m; }), cumul = ps.mode === 'cumulative';
    function cm(a) { var t = 0; return a.map(function (v) { return t += v; }); }
    function ser(name, color, dash, fn) { var v = ms.map(function (x) { return by[x.m] ? fn(by[x.m]) : 0; }); return { name: name, color: color, dash: dash, vals: cumul ? cm(v) : v }; }
    var line = trLine('Enrollment trend', (cumul ? 'Running total' : 'Per month') + ' by enrollment month. Idle means not started or inactive for 6 months.', labels, [ser('Enrollments', 'var(--text)', '', function (o) { return o.n; }), ser('Certified', 'var(--ok)', '6 3', function (o) { return o.c; }), ser('Idle', 'var(--bad)', '2 3', function (o) { return o.idle; })]);
    var tg = h('div', { class: 'tabs sm', style: 'margin:0 0 0 auto' }, [['monthly', 'Per month'], ['cumulative', 'Running total']].map(function (o) { return h('button', { class: (ps.mode || 'monthly') === o[0] ? 'on' : '', onclick: function () { ps.mode = o[0]; repaint(); } }, o[1]); }));
    var hd = line.querySelector('.trh'); if (hd) hd.appendChild(tg);
    var started = (all.in_progress || 0) + (all.passed || 0) + (all.certified || 0), idle = (all.inactive || 0) + (all.not_started || 0);
    var fun = trBars('Progress funnel', 'Share of all enrollments in this selection', [{ name: 'Enrolled', total: n, color: 'var(--text)' }, { name: 'Started (any progress)', total: started, color: 'var(--warn)' }, { name: 'Passed', total: (all.passed || 0) + (all.certified || 0), color: 'var(--primary)' }, { name: 'Certified', total: all.certified || 0, color: 'var(--ok)' }, { name: 'Idle', total: idle, color: 'var(--bad)' }], { plain: true, base: n || 1 });
    return h('div', {}, line, fun);
  }

  PAGES.academies = function (box) {
    if (S.sub === 'performance') return PAGES.platforms(box);
    if (S.sub === 'elearning' || S.sub === 'enrichment') return platformPage(box, S.sub);
    var tab = S.accTab || 'enrollments';
    var tabsBar = h('div', { class: 'tabs' }, [['enrollments', 'All enrollments'], ['certificates', 'Certificates and validity'], ['trends', 'Trends and progress']].map(function (x) { return h('button', { class: tab === x[0] ? 'on' : '', onclick: function () { S.accTab = x[0]; render(); } }, x[1]); }));
    if (tab === 'enrollments') return enrollView(box, tabsBar);
    if (tab === 'trends') return trendsView(box, tabsBar);
    box.appendChild(head(t('academies') + ' · Accreditation', 'The newest certificate of each person in each path (School, Teacher, Admin) decides validity for 3 years. While it is valid, that person\'s older certificates count as valid too. Use Certificate = Newest achievement for one row per person and path.', [h('button', { class: 'btn', onclick: function () { api('export', { dataset: 'certs', filter: cleanF(st.f) }).then(function (r) { csv(exportCols(r, 'certs', CERT_COLS), 'certificates'); }).catch(function (e) { toast(e.message, true); }); } }, t('export') + ' (filtered)'), h('button', { class: 'btn', onclick: function () { api('export', { dataset: 'certs', filter: cleanF(st.f) }).then(function (r) { xlsx(exportCols(r, 'certs', CERT_COLS), 'certificates'); }).catch(function (e) { toast(e.message, true); }); } }, 'Excel (filtered)')]));
    var st = S.certState = S.certState || { page: 1, f: {}, period: '' };
    if (S.search) { st.f.q = S.search; S.search = null; st.page = 1; }
    function cleanF(f) { return cleanFilters(f); }
    var sumBox = h('div'), filt = h('div'), tbl = h('div'), pg = h('div'), ph = skeleton(), seq = 0, timer = null, stat = mkStatus(sumBox);
    function iso(d) { return d.toISOString().slice(0, 10); }
    function setPeriod(v) {
      st.period = v; var now = new Date(), y = now.getFullYear(), f = st.f;
      if (!v) { f.issuedFrom = ''; f.issuedTo = ''; }
      else if (v === '30' || v === '90') { var d0 = new Date(now); d0.setDate(d0.getDate() - Number(v)); f.issuedFrom = iso(d0); f.issuedTo = iso(now); }
      else if (v === 'ytd') { f.issuedFrom = y + '-01-01'; f.issuedTo = iso(now); }
      else if (v === 'lastyear') { f.issuedFrom = (y - 1) + '-01-01'; f.issuedTo = (y - 1) + '-12-31'; }
    }
    function fetchRows(first) {
      var my = ++seq; tbl.style.opacity = '.55'; stat.on(first ? 'Loading data' : 'Applying filters');
      memoApi('certs', { filter: cleanF(st.f), page: st.page, per: perOf(st), facets: !S.cache.certFacets }).then(function (d) {
        if (my !== seq) return; tbl.style.opacity = ''; stat.off();
        if (d.facets) S.cache.certFacets = d.facets;
        if (ph.parentNode) ph.remove();
        if (first || !filt.firstChild) buildFilters();
        drawSummary(d.summary); drawTable(d);
      }).catch(function (e) { if (my !== seq) return; tbl.style.opacity = ''; stat.off(); if (ph.parentNode) ph.remove(); tbl.replaceChildren(h('div', { class: 'card' }, h('b', {}, 'Could not load data'), h('p', { class: 'sub' }, e.message))); });
    }
    function change(delay) { st.page = 1; clearTimeout(timer); timer = setTimeout(function () { fetchRows(false); }, delay || 0); }
    function sel(key, label, opts, all) {
      var el = h('select', { onchange: function () { st.f[key] = el.value; change(); } }, h('option', { value: '' }, all), opts.map(function (o) { return h('option', { value: o, selected: st.f[key] === o }, o); }));
      return h('label', { class: 'ff' }, h('span', {}, label), el);
    }
    function txt(key, label, ph2, type) {
      var el = h('input', { type: type || 'text', placeholder: ph2 || '', value: st.f[key] || '', oninput: function () { st.f[key] = el.value; if (/^(issued|exp)/.test(key)) st.period = key.indexOf('issued') === 0 ? 'custom' : st.period; change(type === 'date' ? 0 : 350); } });
      return h('label', { class: 'ff' }, h('span', {}, label), el);
    }
    function buildFilters() {
      var fc = S.cache.certFacets || {};
      var per = h('select', { onchange: function () { setPeriod(per.value); issF.value = st.f.issuedFrom || ''; issT.value = st.f.issuedTo || ''; change(); } },
        [['', 'Any time'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['ytd', 'This year'], ['lastyear', 'Last year'], ['custom', 'Custom dates']].map(function (o) { return h('option', { value: o[0], selected: (st.period || '') === o[0] }, o[1]); }));
      var issF = h('input', { type: 'date', value: st.f.issuedFrom || '', oninput: function () { st.f.issuedFrom = issF.value; st.period = 'custom'; per.value = 'custom'; change(); } });
      var issT = h('input', { type: 'date', value: st.f.issuedTo || '', oninput: function () { st.f.issuedTo = issT.value; st.period = 'custom'; per.value = 'custom'; change(); } });
      filt.replaceChildren(h('div', { class: 'card fgrid' },
        txt('q', 'Search', 'Name, school, course...'),
        multiSel(st, 'path', 'Path', fc.paths || PATHS, 'All paths', change),
        multiSel(st, 'status', 'Status', ['Valid', 'Expired'], 'All statuses', change),
        multiSel(st, 'role', 'Role', fc.roles || [], 'All roles', change),
        txt('school', 'School', 'School name contains...'),
        txt('group', 'Group', 'Group name or ID'),
        multiSel(st, 'rank', 'Certificate', ['Newest achievement', 'Older certificate'], 'All certificates', change),
        multiSel(st, 'country', 'Country', fc.countries || [], 'All countries', change),
        multiSel(st, 'supervisor', 'Supervisor', fc.supervisors || [], 'All supervisors', change),
        multiSel(st, 'course', 'Course', fc.courses || [], 'All courses', change),
        h('label', { class: 'ff' }, h('span', {}, 'Issued period'), per),
        h('label', { class: 'ff' }, h('span', {}, 'Issued from'), issF),
        h('label', { class: 'ff' }, h('span', {}, 'Issued to'), issT),
        txt('expFrom', 'Expires from', '', 'date'), txt('expTo', 'Expires to', '', 'date'),
        h('div', { class: 'ff', style: 'align-self:end' }, h('button', { class: 'btn', onclick: function () { st.f = {}; st.period = ''; st.page = 1; buildFilters(); fetchRows(false); } }, 'Reset filters'))));
    }
    function drawSummary(sm) {
      var bp = sm.byPath || {}, n = Object.keys(st.f).filter(function (k) { return fActive(st.f[k]); }).length;
      var tiles = [kpi('Matching certificates', num(sm.total), n ? n + ' filter' + (n > 1 ? 's' : '') + ' active' : 'no filters'), kpi('Valid', num(sm.valid), sm.total ? pct(sm.valid / sm.total) : '-'), kpi('Expired', num(sm.expired), sm.total ? pct(sm.expired / sm.total) : '-'), kpi('People (newest per path)', num((sm.people || {}).total || 0), num((sm.people || {}).valid || 0) + ' valid')];
      var chips = PATHS.filter(function (p) { return bp[p]; }).map(function (p) { var b = bp[p]; return h('button', { class: 'chipb' + (st.f.path === p ? ' on' : ''), title: 'Filter to ' + p + ' path', onclick: function () { st.f.path = st.f.path === p ? '' : p; buildFilters(); change(); } }, h('b', {}, p), h('span', {}, num(b.valid) + ' valid'), h('small', {}, 'of ' + num(b.total) + ' · ' + num(b.expired) + ' expired')); });
      var lv = sm.schoolLevels || {}, lvNames = ['Silver', 'Gold', 'Diamond', 'Unclassified'].filter(function (k) { return lv[k]; });
      var school = bp.School ? h('div', { class: 'card schoolbar' }, h('b', {}, 'School path'), h('span', {}, num(bp.School.valid) + ' valid certificates'), h('span', { class: 'sub' }, num(sm.validSchools) + ' schools with a valid certificate'), lvNames.map(function (k) { return h('span', { class: 'lvl' }, k + ': ', h('b', {}, num(lv[k].valid)), ' valid / ' + num(lv[k].total)); })) : null;
      sumBox.replaceChildren.apply(sumBox, [h('div', { class: 'grid g4 strip' }, tiles), h('div', { class: 'chiprow' }, chips), emptyHint(sm, n), school].filter(Boolean));
    }
    function drawTable(d) {
      S.lastCertD = d; tbl.replaceChildren(h('div', { style: 'display:flex;justify-content:flex-end;margin-bottom:8px' }, colChooser('certs', CERT_COLS, function () { drawTable(S.lastCertD); })), h('div', { class: 'card' }, table(visibleCols('certs', CERT_COLS), d.rows, null, { sortable: false })));
      var pages = Math.max(1, Math.ceil(d.total / d.per));
      pg.replaceChildren(h('div', { class: 'pager' }, h('button', { class: 'btn', disabled: st.page <= 1, onclick: function () { st.page--; fetchRows(false); } }, '‹'), 'Page ' + st.page + ' of ' + pages + ' · ' + num(d.total) + ' rows', h('button', { class: 'btn', disabled: st.page >= pages, onclick: function () { st.page++; fetchRows(false); } }, '›'), perSel(st, function () { fetchRows(false); })));
    }
    box.appendChild(tabsBar); box.appendChild(sumBox); box.appendChild(filt); box.appendChild(stat.el); box.appendChild(ph); box.appendChild(tbl); box.appendChild(pg);
    fetchRows(true);
  };
  /** Explains a zero for supervisors: records are linked to them through the CRM School Group ID. */
  function emptyHint(sm, nFilters) {
    if (sm.total || nFilters || S.user.role !== 'PS Supervisor') return null;
    return h('div', { class: 'card', style: 'margin-bottom:12px' }, h('b', {}, 'Nothing is linked to ' + S.user.name + ' yet'), h('p', { class: 'sub', style: 'margin:6px 0 0' }, 'Records reach a supervisor through the CRM: the client\'s "Assigned To" must match this name, and its School Group ID must match the platform group. Ask an admin to check the Clients tab and run the pipeline again.'));
  }
  var ENR_STATES = ['Certified', 'Passed, no certificate', 'In progress', 'Enrolled'];
  /** Accreditation trends: how certificates and enrollments move month by month (one request, charts drawn here). */
  var TR_COL = { Overall: 'var(--text)', School: 'var(--p-school)', Teacher: 'var(--p-teacher)', Admin: 'var(--p-admin)' };
  var TR_DASH = { Overall: '', School: '', Teacher: '6 3', Admin: '2 3' };
  function trFill(list, from, to) {
    var by = {}; list.forEach(function (x) { by[x.m] = x; });
    var keys = Object.keys(by).sort(); if (!keys.length) return [];
    var a = from || keys[0], b = to || keys[keys.length - 1], out = [], y = Number(a.slice(0, 4)), m = Number(a.slice(5, 7));
    while (true) { var k = y + '-' + (m < 10 ? '0' : '') + m; if (k > b || out.length > 240) break; out.push(by[k] || { m: k, total: 0, valid: 0, expired: 0, byPath: {}, enr: 0, cert: 0 }); m++; if (m > 12) { m = 1; y++; } }
    return out;
  }
  function trShort(ym) { return MONTHS[Number(ym.slice(5, 7)) - 1] + (ym.slice(5, 7) === '01' ? " '" + ym.slice(2, 4) : ''); }
  /** One shared tooltip for all trend charts. */
  function trTip(wrap, html, x, y) {
    var tip = wrap.querySelector('.trtip'); if (!tip) { tip = h('div', { class: 'trtip' }); wrap.appendChild(tip); }
    if (html === null) { tip.style.display = 'none'; return; }
    tip.innerHTML = html; tip.style.display = 'block';
    var w = wrap.clientWidth, tw = tip.offsetWidth; tip.style.left = Math.max(4, Math.min(w - tw - 4, x + 12)) + 'px'; tip.style.top = Math.max(0, y - 10) + 'px';
  }
  /** Line chart with a hover crosshair. series: [{name, color, dash, vals[]}], labels: x labels. */
  /** Keeps chart text and marks at a fixed pixel size: the SVG is scaled by its viewBox, so --k (user units per pixel) cancels that scale. */
  function trFit(el) {
    function f() { var w = el.getBoundingClientRect().width, vb = el.viewBox && el.viewBox.baseVal ? el.viewBox.baseVal.width : 0; if (w > 0 && vb > 0) el.style.setProperty('--k', (vb / w).toFixed(4)); }
    f(); if (window.ResizeObserver) new ResizeObserver(f).observe(el); else window.addEventListener('resize', f);
  }
  function trLine(title, note, labels, series, o) {
    o = o || {};
    var nar = window.innerWidth < 700, W = nar ? 380 : 1100, H = nar ? 240 : 270, L = nar ? 38 : 52, R = nar ? 74 : 110, T = 14, B = 28, n = labels.length, wrap = h('div', { class: 'card trc' }), tick = o.fmt || num;
    wrap.appendChild(h('div', { class: 'trh' }, h('b', {}, title), h('span', { class: 'sub' }, note || '')));
    if (!n || !series.length) { wrap.appendChild(h('p', { class: 'sub' }, 'No data for this selection.')); return wrap; }
    var mx = Math.max.apply(null, [1].concat.apply([], series.map(function (s) { return s.vals; }))), step = Math.pow(10, Math.floor(Math.log(mx) / Math.LN10)), nice = Math.ceil(mx / step) * step;
    if (nice / step < 2) nice = step * 2; else if (nice / step > 6 && nice / step < 8) nice = step * 8;
    var X = function (i) { return L + (n === 1 ? (W - L - R) / 2 : i * (W - L - R) / (n - 1)); }, Y = function (v) { return T + (H - T - B) * (1 - v / nice); }, g = '';
    for (var k = 0; k <= 4; k++) { var v = nice * k / 4, y = Y(v); g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y + '" y2="' + y + '" stroke="var(--line)" stroke-width="1"/><text x="' + (L - 6) + '" y="' + (y + 4) + '" text-anchor="end" class="tk" fill="var(--muted)">' + tick(v) + '</text>'; }
    var every = Math.max(1, Math.ceil(n / (nar ? 5 : 12)));
    labels.forEach(function (lb, i) { if (i % every === 0 || i === n - 1 && n < 14) g += '<text x="' + X(i) + '" y="' + (H - 8) + '" text-anchor="middle" class="tk" fill="var(--muted)">' + trShort(lb) + '</text>'; });
    var ends = [];
    series.forEach(function (s) {
      var pts = s.vals.map(function (v, i) { return X(i) + ',' + Y(v); }).join(' ');
      g += '<polyline fill="none" stroke="' + s.color + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"' + (s.dash ? ' stroke-dasharray="' + s.dash + '"' : '') + ' points="' + pts + '"/>';
      if (n <= 36) s.vals.forEach(function (v, i) { g += '<circle cx="' + X(i) + '" cy="' + Y(v) + '" r="2.6" fill="' + s.color + '" stroke="var(--card)" stroke-width="2"/>'; });
      ends.push({ s: s, y: Y(s.vals[n - 1]) });
    });
    ends.sort(function (a, b) { return a.y - b.y; }); for (var e = 1; e < ends.length; e++) if (ends[e].y - ends[e - 1].y < 13) ends[e].y = ends[e - 1].y + 13;
    ends.forEach(function (x) { g += '<text x="' + (W - R + 8) + '" y="' + (x.y + 4) + '" class="lb" fill="var(--text)">' + x.s.name + '</text>'; });
    var svg = h('div'); svg.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + title + '" style="width:100%;height:auto;display:block">' + g + '<line class="cx" y1="' + T + '" y2="' + (H - B) + '" stroke="var(--line2)" stroke-width="1" style="display:none"/><rect class="hit" x="' + L + '" y="' + T + '" width="' + (W - L - R) + '" height="' + (H - T - B) + '" fill="transparent"/></svg>';
    var el = svg.firstChild, cx = el.querySelector('.cx'), hit = el.querySelector('.hit');
    function at(ev) {
      var r = el.getBoundingClientRect(), px = (ev.clientX - r.left) * W / r.width, i = Math.max(0, Math.min(n - 1, Math.round((px - L) / ((W - L - R) / Math.max(1, n - 1)))));
      cx.setAttribute('x1', X(i)); cx.setAttribute('x2', X(i)); cx.style.display = '';
      trTip(wrap, '<b>' + monthLabel(labels[i]) + '</b>' + series.map(function (s) { return '<div><i style="background:' + s.color + '"></i>' + s.name + ': <b>' + tick(s.vals[i]) + '</b></div>'; }).join(''), (ev.clientX - wrap.getBoundingClientRect().left), (ev.clientY - wrap.getBoundingClientRect().top));
    }
    hit.addEventListener('mousemove', at); hit.addEventListener('mouseleave', function () { cx.style.display = 'none'; trTip(wrap, null); });
    wrap.appendChild(svg); trFit(svg.firstChild);
    wrap.appendChild(h('details', { class: 'trtab' }, h('summary', {}, 'Table view'), h('div', { class: 'tw' }, h('table', {}, h('thead', {}, h('tr', {}, [h('th', {}, 'Month')].concat(series.map(function (s) { return h('th', {}, s.name); })))), h('tbody', {}, labels.map(function (lb, i) { return h('tr', {}, [h('td', {}, monthLabel(lb))].concat(series.map(function (s) { return h('td', {}, tick(s.vals[i])); }))); }))))));
    return wrap;
  }
  /** Stacked columns (valid over expired) per month, or a single series when only one is given. */
  function trStack(title, note, labels, parts, o) {
    var W = (o && o.W) || 1100, H = 230, L = 40, T = 10, B = 28, n = labels.length, wrap = h('div', { class: 'card trc' });
    wrap.appendChild(h('div', { class: 'trh' }, h('b', {}, title), h('span', { class: 'sub' }, note || '')));
    if (!n) { wrap.appendChild(h('p', { class: 'sub' }, 'No data for this selection.')); return wrap; }
    wrap.appendChild(h('div', { class: 'trlg' }, parts.map(function (p) { return h('span', {}, h('i', { style: 'background:' + p.color + (p.hatch ? ';background-image:repeating-linear-gradient(45deg,transparent 0 3px,rgba(255,255,255,.55) 3px 5px)' : '') }), p.name); })));
    var tot = labels.map(function (l, i) { return parts.reduce(function (a, p) { return a + p.vals[i]; }, 0); }), mx = Math.max.apply(null, tot.concat([1])), bw = (W - L - 6) / n, g = '';
    for (var k = 0; k <= 4; k++) { var v = Math.ceil(mx * k / 4), y = T + (H - T - B) * (1 - v / Math.max(1, Math.ceil(mx / 4) * 4)); g += '<line x1="' + L + '" x2="' + (W - 6) + '" y1="' + y + '" y2="' + y + '" stroke="var(--line)"/><text x="' + (L - 6) + '" y="' + (y + 4) + '" text-anchor="end" class="tk" fill="var(--muted)">' + num(v) + '</text>'; }
    var top = Math.max(1, Math.ceil(mx / 4) * 4), every = Math.max(1, Math.ceil(n / 14));
    labels.forEach(function (lb, i) {
      var x = L + i * bw + Math.min(3, bw * 0.15), w = Math.max(2, bw - Math.min(6, bw * 0.3)), acc = 0;
      parts.forEach(function (p) { var v = p.vals[i]; if (!v) return; var hh = (H - T - B) * v / top, y = T + (H - T - B) - (H - T - B) * (acc + v) / top; acc += v; g += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + Math.max(1, hh - 1) + '" rx="2" fill="' + p.color + '"' + (p.opacity ? ' fill-opacity="' + p.opacity + '"' : '') + '/>'; });
      if (i % every === 0) g += '<text x="' + (x + w / 2) + '" y="' + (H - 8) + '" text-anchor="middle" class="tk" fill="var(--muted)">' + trShort(lb) + '</text>';
      g += '<rect class="hb" data-i="' + i + '" x="' + (L + i * bw) + '" y="' + T + '" width="' + bw + '" height="' + (H - T - B) + '" fill="transparent"/>';
    });
    var svg = h('div'); svg.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + title + '" style="width:100%;height:auto;display:block">' + g + '</svg>';
    svg.querySelectorAll('.hb').forEach(function (r) {
      r.addEventListener('mousemove', function (ev) { var i = Number(r.getAttribute('data-i')), b = wrap.getBoundingClientRect(); trTip(wrap, '<b>' + monthLabel(labels[i]) + '</b>' + parts.map(function (p) { return '<div><i style="background:' + p.color + '"></i>' + p.name + ': <b>' + num(p.vals[i]) + '</b></div>'; }).join(''), ev.clientX - b.left, ev.clientY - b.top); });
      r.addEventListener('mouseleave', function () { trTip(wrap, null); });
    });
    wrap.appendChild(svg); trFit(svg.firstChild);
    wrap.appendChild(h('details', { class: 'trtab' }, h('summary', {}, 'Table view'), h('div', { class: 'tw' }, h('table', {}, h('thead', {}, h('tr', {}, [h('th', {}, 'Month')].concat(parts.map(function (p) { return h('th', {}, p.name); })))), h('tbody', {}, labels.map(function (lb, i) { return h('tr', {}, [h('td', {}, monthLabel(lb))].concat(parts.map(function (p) { return h('td', {}, num(p.vals[i])); }))); }))))));
    return wrap;
  }
  /** Horizontal bars: label, valid share filled, total as the track. */
  function trBars(title, note, rows, o) {
    o = o || {}; var wrap = h('div', { class: 'card trc' }, h('div', { class: 'trh' }, h('b', {}, title), h('span', { class: 'sub' }, note || '')));
    if (!rows.length) { wrap.appendChild(h('p', { class: 'sub' }, 'No data for this selection.')); return wrap; }
    var mx = Math.max.apply(null, rows.map(function (r) { return r.total; }).concat([1]));
    wrap.appendChild(h('div', { class: 'trb' }, rows.map(function (r) {
      if (o.plain) {
        var base = o.base || rows.reduce(function (a, x) { return a + x.total; }, 0) || 1, sh = Math.round(1000 * r.total / base) / 10;
        return h('div', { class: 'trr', title: r.name + ': ' + num(r.total) + ' (' + sh + '%)' }, h('span', { class: 'n' }, r.name),
          h('span', { class: 'tk' }, h('span', { class: 'tt', style: 'width:' + (100 * r.total / mx) + '%;background:' + (r.color || o.color || 'var(--primary)') })), h('span', { class: 'c' }, num(r.total) + ' (' + sh + '%)'));
      }
      var pct = r.total ? Math.round(100 * (r.valid != null ? r.valid : 0) / r.total) : 0;
      return h('div', { class: 'trr', title: r.name + ': ' + num(r.valid) + ' valid of ' + num(r.total) + ' (' + pct + '%)' }, h('span', { class: 'n' }, r.name),
        h('span', { class: 'tk' }, h('span', { class: 'tt', style: 'width:' + (100 * r.total / mx) + '%' }, h('span', { class: 'vv', style: 'width:' + pct + '%;background:' + (o.color || 'var(--ok)') }))), h('span', { class: 'c' }, num(r.valid) + ' / ' + num(r.total)));
    })));
    return wrap;
  }
  function trDelta(now, prev) {
    if (!prev) return now ? 'Nothing in the same period last year' : 'No activity yet';
    var d = Math.round(100 * (now - prev) / prev); return (d >= 0 ? '+' : '') + d + '% vs same period last year (' + num(prev) + ')';
  }
  /** MTD, QTD and YTD cards from the server periods block. */
  function trPeriods(P) {
    var d = new Date(P.asOf + 'T00:00:00'), q = Math.floor(d.getMonth() / 3) + 1, labs = { mtd: 'Month to date (' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() + ')', qtd: 'Quarter to date (Q' + q + ' ' + d.getFullYear() + ')', ytd: 'Year to date (' + d.getFullYear() + ')' };
    function strip(title, o) { return h('div', { class: 'trper' }, h('div', { class: 'sub trpt' }, title), h('div', { class: 'grid g3 strip' }, ['mtd', 'qtd', 'ytd'].map(function (k) { return kpi(labs[k], o[k].now, trDelta(o[k].now, o[k].prev)); }))); }
    return h('div', {}, strip('Certificates issued', P.certs), strip('New enrollments', P.enrolls), h('p', { class: 'sub trnote', style: 'margin:4px 2px 0' }, 'Counted up to ' + P.asOf + ' and compared with the same days one year earlier. Cards follow the path, country and supervisor filters; the Issued period filter does not apply to them.'));
  }
  function trendsView(box, tabsBar) {
    var st = S.trState = S.trState || { f: { status: [], path: [] }, period: '', mode: 'monthly' };
    box.appendChild(head(t('academies') + ' · Accreditation', 'How certificates and enrollments move over time. Filter by status (Valid or Expired) and by path (School, Teacher, Admin); every chart follows the filters.'));
    var filt = h('div'), body = h('div'), seq = 0, stat = mkStatus(body);
    function iso(d) { return d.toISOString().slice(0, 10); }
    function setPeriod(v) {
      st.period = v; var now = new Date(), y = now.getFullYear(), f = st.f; f.issuedFrom = ''; f.issuedTo = '';
      if (v === '12') { var d0 = new Date(now.getFullYear(), now.getMonth() - 11, 1); f.issuedFrom = iso(new Date(d0.getTime() - d0.getTimezoneOffset() * 60000)); }
      else if (v === 'ytd') { f.issuedFrom = y + '-01-01'; f.issuedTo = iso(now); }
      else if (v === 'lastyear') { f.issuedFrom = (y - 1) + '-01-01'; f.issuedTo = (y - 1) + '-12-31'; }
    }
    function seg(label, key, opts) {
      var cur = st.f[key] || [], isAll = !cur.length;
      return h('div', { class: 'trseg' }, h('span', { class: 'sl' }, label), h('div', { class: 'tabs sm' }, [['', 'All']].concat(opts.map(function (o) { return [o, o]; })).map(function (o) {
        var on = o[0] === '' ? isAll : cur.indexOf(o[0]) >= 0;
        return h('button', { class: on ? 'on' : '', 'aria-pressed': on ? 'true' : 'false', onclick: function () { if (o[0] === '') st.f[key] = []; else { var c = (st.f[key] || []).slice(), i = c.indexOf(o[0]); if (i >= 0) c.splice(i, 1); else c.push(o[0]); st.f[key] = c.length >= opts.length ? [] : c; } buildFilters(); go(); } }, o[1]);
      })));
    }
    function buildFilters() {
      var fc = S.cache.trFacets || {};
      function dd(key, label, opts, all) { var el = h('select', { onchange: function () { st.f[key] = el.value; go(); } }, h('option', { value: '' }, all), opts.map(function (o) { return h('option', { value: o, selected: st.f[key] === o }, o); })); return h('label', { class: 'ff' }, h('span', {}, label), el); }
      var per = h('select', { onchange: function () { setPeriod(per.value); go(); } }, [['', 'All time'], ['12', 'Last 12 months'], ['ytd', 'This year'], ['lastyear', 'Last year']].map(function (o) { return h('option', { value: o[0], selected: (st.period || '') === o[0] }, o[1]); }));
      var mode = h('div', { class: 'trseg' }, h('span', { class: 'sl' }, 'Line shows'), h('div', { class: 'tabs sm' }, [['monthly', 'Per month'], ['cumulative', 'Running total']].map(function (o) { return h('button', { class: st.mode === o[0] ? 'on' : '', 'aria-pressed': st.mode === o[0] ? 'true' : 'false', onclick: function () { st.mode = o[0]; buildFilters(); if (S.trData) draw(S.trData); } }, o[1]); })));
      var exp = h('div', { class: 'trseg' }, h('span', { class: 'sl' }, 'Expiry'), h('div', { class: 'tabs sm' }, [[false, 'Any'], [true, 'Within 3 months']].map(function (o) { return h('button', { class: !!st.exp === o[0] ? 'on' : '', 'aria-pressed': !!st.exp === o[0] ? 'true' : 'false', title: 'Valid certificates that expire in the next 90 days', onclick: function () {
        st.exp = o[0]; if (st.exp) { var t0 = new Date(), t1 = new Date(t0.getTime() + 90 * 864e5); st.f.status = ['Valid']; st.f.expFrom = iso(t0); st.f.expTo = iso(t1); } else { st.f.expFrom = ''; st.f.expTo = ''; } buildFilters(); go(); } }, o[1]); })));
      filt.replaceChildren(h('div', { class: 'card trf' }, seg('Status', 'status', ['Valid', 'Expired']), exp, seg('Path', 'path', ['School', 'Teacher', 'Admin']), mode,
        h('label', { class: 'ff' }, h('span', {}, 'Issued'), per), dd('country', 'Country', fc.countries || [], 'All countries'), dd('supervisor', 'Supervisor', fc.supervisors || [], 'All supervisors')));
    }
    function cum(a) { var s = 0; return a.map(function (v) { return s += v; }); }
    function draw(d) {
      S.trData = d; var T = d.totals, months = trFill(d.months), labels = months.map(function (x) { return x.m; }), cumul = st.mode === 'cumulative';
      var paths = (st.f.path && st.f.path.length ? st.f.path : ['School', 'Teacher', 'Admin']).filter(function (p) { return ['School', 'Teacher', 'Admin'].indexOf(p) >= 0; });
      var stl = (st.f.status || []).length === 1 ? st.f.status[0] : 'All';
      function ser(name, fn) { var v = months.map(fn); return { name: name, color: TR_COL[name] || 'var(--text)', dash: TR_DASH[name] || '', vals: cumul ? cum(v) : v }; }
      var lines = [ser('Overall', function (m) { return m.total; })];
      if (paths.length > 1 || (st.f.path || []).length !== 1) paths.forEach(function (p) { lines.push(ser(p, function (m) { return (m.byPath[p] || {}).total || 0; })); });
      var rate = T.total ? Math.round(100 * T.valid / T.total) : 0, last12 = months.slice(-12).reduce(function (a, m) { return a + m.total; }, 0), prev12 = months.slice(-24, -12).reduce(function (a, m) { return a + m.total; }, 0);
      var chg = prev12 ? Math.round(100 * (last12 - prev12) / prev12) : null;
      var expN = (d.expiring || []).filter(function (x) { var now = new Date(), a = now.getFullYear() + '-' + ('0' + (now.getMonth() + 1)).slice(-2), b = new Date(now.getFullYear(), now.getMonth() + 12, 1); return x.m >= a && x.m < b.getFullYear() + '-' + ('0' + (b.getMonth() + 1)).slice(-2); }).reduce(function (a, x) { return a + x.total; }, 0);
      var tiles = [kpi('Certificates', T.total, stl === 'All' ? 'Issued in this selection' : stl + ' only'), kpi('Valid', T.valid, rate + '% of the selection'), kpi('Expired', T.expired, num(T.total ? 100 - rate : 0) + '% of the selection'),
        kpi('Last 12 months', last12, chg === null ? 'No earlier year to compare' : (chg >= 0 ? '+' : '') + chg + '% vs the 12 months before'), kpi('Expiring in 12 months', expN, 'Valid now, due for renewal')];
      if (d.expiringSoon !== undefined) tiles.push(kpi('Expiring in 3 months', d.expiringSoon, 'Valid now, next 90 days'));
      var enrLab = trFill(d.months.filter(function (m) { return m.enr; })), enrCum = cumul;
      var enrSeries = [{ name: 'Enrolled', color: 'var(--p-teacher)', dash: '', vals: enrLab.map(function (m) { return m.enr; }) }, { name: 'Certified', color: 'var(--ok)', dash: '6 3', vals: enrLab.map(function (m) { return m.cert; }) }];
      if (enrCum) enrSeries.forEach(function (s) { s.vals = cum(s.vals); });
      var ex = trFill(d.expiring || []), nowM = new Date().toISOString().slice(0, 7), exBy = {}; (d.expiring || []).forEach(function (x) { exBy[x.m] = x; });
      var exFut = ex.filter(function (x) { return x.m >= nowM; }).slice(0, 24);
      var sl = ['Silver', 'Gold', 'Diamond'].filter(function (k) { return d.schoolLevels && d.schoolLevels[k]; }).map(function (k) { return { name: k, total: d.schoolLevels[k].total, valid: d.schoolLevels[k].valid }; });
      var funnel = ['Enrolled', 'In progress', 'Passed no certificate', 'Certified'].filter(function (k) { return (d.enrollStates || {})[k]; }).map(function (k) { return { name: k, total: d.enrollTotal || 0, valid: d.enrollStates[k] }; });
      body.replaceChildren(
        h('div', { class: 'grid g4 strip', style: 'grid-template-columns:repeat(auto-fit,minmax(170px,1fr))' }, tiles),
        d.periods ? trPeriods(d.periods) : '',
        trLine('Certificates issued over time', (cumul ? 'Running total' : 'Per month') + ' by issue date. Overall plus one line per path. ' + (stl === 'All' ? 'Includes valid and expired certificates.' : 'Shows ' + stl.toLowerCase() + ' certificates only.'), labels, lines),
        h('div', { class: 'grid g2' },
          trStack('Valid and expired by issue month', 'Status today of the certificates issued in each month', labels, [{ name: 'Valid', color: 'var(--ok)', vals: months.map(function (m) { return m.valid; }) }, { name: 'Expired', color: 'var(--bad)', vals: months.map(function (m) { return m.expired; }), hatch: true }], { W: 480 }),
          trStack('Valid certificates by expiry month', 'Renewal workload: when today\'s valid certificates run out', exFut.map(function (x) { return x.m; }), paths.map(function (p) { return { name: p, color: TR_COL[p], vals: exFut.map(function (x) { return (x.byPath || {})[p] || 0; }) }; }), { W: 480 })),
        trLine('Enrollment progress', (enrCum ? 'Running total' : 'Per month') + ' by enrollment date: people who enrolled and people who became certified.', enrLab.map(function (m) { return m.m; }), enrSeries),
        h('div', { class: 'grid g3' },
          trBars('Enrollments by state', 'Bar = share of all enrollments in this selection', funnel, { color: 'var(--p-teacher)' }),
          trBars('Time to certify', d.timeToCert && d.timeToCert.n ? 'Days from enrollment to certificate. Median ' + d.timeToCert.median + ' days, average ' + d.timeToCert.mean + ' days, ' + num(d.timeToCert.n) + ' certified enrollments.' : 'No certified enrollments in this selection', d.timeToCert ? d.timeToCert.buckets : [], { plain: true, color: 'var(--p-teacher)' }),
          trBars('School accreditation by level', 'Valid certificates out of all issued, per level', sl, { color: 'var(--p-school)' })),
        h('div', { class: 'grid g2' },
          trBars('Top countries', 'Valid share of certificates issued', d.countries || []),
          trBars('Top supervisors', 'Valid share of certificates issued', d.supervisors || [])),
        h('p', { class: 'sub trnote' }, 'Status is as of the last data refresh. "Valid" follows the 3 year rule per person and path. Enrollment charts use the country, supervisor and path filters; Status does not apply to enrollments.'));
    }
    function go() {
      var my = ++seq; stat.on('Loading trends');
      memoApi('certTrend', { filter: Object.assign(cleanFilters(st.f), { asOf: iso(new Date()) }), facets: !S.cache.trFacets }).then(function (d) {
        if (my !== seq) return; stat.off(); if (d.facets) { S.cache.trFacets = d.facets; buildFilters(); } draw(d);
      }).catch(function (e) { if (my !== seq) return; stat.off(); body.replaceChildren(h('div', { class: 'card' }, h('b', {}, 'Could not load trends'), h('p', { class: 'sub' }, e.message))); });
    }
    buildFilters(); box.appendChild(tabsBar); box.appendChild(filt); box.appendChild(stat.el); box.appendChild(body); body.appendChild(skeleton()); go();
  }
  /** Accreditation: every enrollment (transaction), certified or not. */
  function enrollView(box, tabsBar) {
    box.appendChild(head(t('academies') + ' · Accreditation', 'Every enrollment on the Accreditation platform, whether or not the person is certified. Use the status filter to see who is certified.', [h('button', { class: 'btn', onclick: function () { api('export', { dataset: 'enrollments', filter: cleanF(st.f) }).then(function (r) { csv(exportCols(r, 'enr', ENR_COLS), 'accreditation-enrollments'); }).catch(function (e) { toast(e.message, true); }); } }, t('export') + ' (filtered)'), h('button', { class: 'btn', onclick: function () { api('export', { dataset: 'enrollments', filter: cleanF(st.f) }).then(function (r) { xlsx(exportCols(r, 'enr', ENR_COLS), 'accreditation-enrollments'); }).catch(function (e) { toast(e.message, true); }); } }, 'Excel (filtered)')]));
    var st = S.enrState = S.enrState || { page: 1, f: {}, period: '' };
    if (S.search) { st.f.q = S.search; S.search = null; st.page = 1; }
    function cleanF(f) { return cleanFilters(f); }
    var sumBox = h('div'), filt = h('div'), tbl = h('div'), pg = h('div'), ph = skeleton(), seq = 0, timer = null, stat = mkStatus(sumBox);
    function iso(d) { return d.toISOString().slice(0, 10); }
    function setPeriod(v) {
      st.period = v; var now = new Date(), y = now.getFullYear(), f = st.f;
      if (!v) { f.enrolledFrom = ''; f.enrolledTo = ''; }
      else if (v === '30' || v === '90') { var d0 = new Date(now); d0.setDate(d0.getDate() - Number(v)); f.enrolledFrom = iso(d0); f.enrolledTo = iso(now); }
      else if (v === 'ytd') { f.enrolledFrom = y + '-01-01'; f.enrolledTo = iso(now); }
      else if (v === 'ay') { var ay = now.getMonth() >= 6 ? y : y - 1; f.enrolledFrom = ay + '-07-01'; f.enrolledTo = iso(now); }
      else if (v === 'lastyear') { f.enrolledFrom = (y - 1) + '-01-01'; f.enrolledTo = (y - 1) + '-12-31'; }
    }
    function fetchRows(first) {
      var my = ++seq; tbl.style.opacity = '.55'; stat.on(first ? 'Loading data' : 'Applying filters');
      memoApi('enrolls', { filter: cleanF(st.f), page: st.page, per: perOf(st), facets: !S.cache.enrFacets }).then(function (d) {
        if (my !== seq) return; tbl.style.opacity = ''; stat.off();
        if (d.facets) S.cache.enrFacets = d.facets;
        if (ph.parentNode) ph.remove();
        if (first || !filt.firstChild) buildFilters();
        drawSummary(d.summary); drawTable(d);
      }).catch(function (e) { if (my !== seq) return; tbl.style.opacity = ''; stat.off(); if (ph.parentNode) ph.remove(); tbl.replaceChildren(h('div', { class: 'card' }, h('b', {}, 'Could not load enrollments'), h('p', { class: 'sub' }, e.message), h('p', { class: 'sub' }, 'If this says Unknown action, the Apps Script deployment is older than the hub. Paste the latest Code.gs and deploy a new version.'))); });
    }
    function change(delay) { st.page = 1; clearTimeout(timer); timer = setTimeout(function () { fetchRows(false); }, delay || 0); }
    function sel(key, label, opts, all) {
      var el = h('select', { onchange: function () { st.f[key] = el.value; change(); } }, h('option', { value: '' }, all), opts.map(function (o) { return h('option', { value: o, selected: st.f[key] === o }, o); }));
      return h('label', { class: 'ff' }, h('span', {}, label), el);
    }
    function txt(key, label, ph2) {
      var el = h('input', { type: 'text', placeholder: ph2 || '', value: st.f[key] || '', oninput: function () { st.f[key] = el.value; change(350); } });
      return h('label', { class: 'ff' }, h('span', {}, label), el);
    }
    function buildFilters() {
      var fc = S.cache.enrFacets || {};
      var per = h('select', { onchange: function () { setPeriod(per.value); fF.value = st.f.enrolledFrom || ''; fT.value = st.f.enrolledTo || ''; change(); } },
        [['', 'Any time'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['ay', 'This academic year (Jul to Jun)'], ['ytd', 'This calendar year'], ['lastyear', 'Last calendar year'], ['custom', 'Custom dates']].map(function (o) { return h('option', { value: o[0], selected: (st.period || '') === o[0] }, o[1]); }));
      var fF = h('input', { type: 'date', value: st.f.enrolledFrom || '', oninput: function () { st.f.enrolledFrom = fF.value; st.period = 'custom'; per.value = 'custom'; change(); } });
      var fT = h('input', { type: 'date', value: st.f.enrolledTo || '', oninput: function () { st.f.enrolledTo = fT.value; st.period = 'custom'; per.value = 'custom'; change(); } });
      filt.replaceChildren(h('div', { class: 'card fgrid' },
        txt('q', 'Search', 'Name, school, course...'),
        multiSel(st, 'path', 'Path', fc.paths || PATHS, 'All paths', change),
        multiSel(st, 'state', 'Status', ENR_STATES, 'All statuses', change),
        multiSel(st, 'role', 'Role', fc.roles || [], 'All roles', change),
        txt('school', 'School', 'School name contains...'),
        txt('group', 'Group', 'Group name or ID'),
        multiSel(st, 'country', 'Country', fc.countries || [], 'All countries', change),
        multiSel(st, 'supervisor', 'Supervisor', fc.supervisors || [], 'All supervisors', change),
        multiSel(st, 'course', 'Course', fc.courses || [], 'All courses', change),
        h('label', { class: 'ff' }, h('span', {}, 'Enrollment period'), per),
        h('label', { class: 'ff' }, h('span', {}, 'Enrolled from'), fF),
        h('label', { class: 'ff' }, h('span', {}, 'Enrolled to'), fT),
        h('div', { class: 'ff', style: 'align-self:end' }, h('button', { class: 'btn', onclick: function () { st.f = {}; st.period = ''; st.page = 1; buildFilters(); fetchRows(false); } }, 'Reset filters'))));
    }
    function drawSummary(sm) {
      var bs = sm.byState || {}, bp = sm.byPath || {}, n = Object.keys(st.f).filter(function (k) { return fActive(st.f[k]); }).length;
      var cert = bs.Certified || 0, tiles = [kpi('Enrollments', num(sm.total), n ? n + ' filter' + (n > 1 ? 's' : '') + ' active' : 'no filters'), kpi('Certified', num(cert), sm.total ? pct(cert / sm.total) : '-'), kpi('Passed, no certificate', num(bs['Passed, no certificate'] || 0), 'passed the course'), kpi('In progress', num(bs['In progress'] || 0), 'started, not passed'), kpi('Not started', num(bs.Enrolled || 0), 'enrolled, no activity')];
      var chips = PATHS.filter(function (p) { return bp[p]; }).map(function (p) { var b = bp[p]; return h('button', { class: 'chipb' + (st.f.path === p ? ' on' : ''), title: 'Filter to ' + p + ' path', onclick: function () { st.f.path = st.f.path === p ? '' : p; buildFilters(); change(); } }, h('b', {}, p), h('span', {}, num(b.total) + ' enrollments'), h('small', {}, num(b.certified) + ' certified')); });
      var chipsRow = ENR_STATES.filter(function (x) { return bs[x]; }).map(function (x) { return h('button', { class: 'chipb' + (st.f.state === x ? ' on' : ''), onclick: function () { st.f.state = st.f.state === x ? '' : x; buildFilters(); change(); } }, h('b', {}, x), h('span', {}, num(bs[x]))); });
      sumBox.replaceChildren.apply(sumBox, [h('div', { class: 'grid g5 strip' }, tiles), h('div', { class: 'chiprow' }, chips), h('div', { class: 'chiprow' }, chipsRow), emptyHint(sm, n)].filter(Boolean));
    }
    function drawTable(d) {
      S.lastEnrD = d; tbl.replaceChildren(h('div', { style: 'display:flex;justify-content:flex-end;margin-bottom:8px' }, colChooser('enr', ENR_COLS, function () { drawTable(S.lastEnrD); })), h('div', { class: 'card' }, table(visibleCols('enr', ENR_COLS), d.rows, null, { sortable: false })));
      var pages = Math.max(1, Math.ceil(d.total / d.per));
      pg.replaceChildren(h('div', { class: 'pager' }, h('button', { class: 'btn', disabled: st.page <= 1, onclick: function () { st.page--; fetchRows(false); } }, '‹'), 'Page ' + st.page + ' of ' + pages + ' · ' + num(d.total) + ' rows', h('button', { class: 'btn', disabled: st.page >= pages, onclick: function () { st.page++; fetchRows(false); } }, '›'), perSel(st, function () { fetchRows(false); })));
    }
    box.appendChild(tabsBar); box.appendChild(sumBox); box.appendChild(filt); box.appendChild(stat.el); box.appendChild(ph); box.appendChild(tbl); box.appendChild(pg);
    fetchRows(true);
  }


  // ---------- v3.24: Client data (populations per CRM project: students, teachers, admins, others). Edit in the table or in bulk from Excel; every change is reviewed before it is saved.
  var POPF = [['students', 'Students'], ['teachers', 'Teachers'], ['admins', 'Admins'], ['others', 'Others']];
  PAGES.clients = function (box) {
    var st = S.cpState = S.cpState || { page: 1, q: '', sup: '', country: '', edited: false, sort: { k: 'name', dir: 1 } }, dirty = {}, data = null, shown = [];
    var tblBox = h('div'), sumBox = h('div'), bar = h('div'), ph = skeleton(), cardEl = h('div', { class: 'card' }, ph, tblBox);
    function eff(r, f) { var d = dirty[r.projectId]; return d && d[f] !== undefined ? d[f] : r.eff[f]; }
    function allOf(r) { return POPF.reduce(function (a, f) { return a + (Number(eff(r, f[0])) || 0); }, 0); }
    function nDirty() { return Object.keys(dirty).length; }
    function paintBar() {
      var n = nDirty();
      bar.replaceChildren(h('div', { class: 'card', style: 'display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:10px' },
        h('span', { class: 'sub', style: 'flex:1;min-width:220px' }, n ? n + ' unsaved change' + (n > 1 ? 's' : '') + '. Review them before saving.' : (data.canEdit ? 'Type in the white cells, or use Excel for many schools at once. Nothing is saved until you review and confirm.' : 'View only for your role.')),
        n ? h('button', { class: 'btn', onclick: function () { dirty = {}; paintBar(); draw(); } }, 'Discard') : null,
        n ? h('button', { class: 'btn p', onclick: function () { review(Object.keys(dirty).map(function (id) { var o = { projectId: id }; POPF.forEach(function (f) { if (dirty[id][f[0]] !== undefined) o[f[0]] = dirty[id][f[0]]; }); return o; })); } }, 'Review changes') : null));
    }
    function paintSum() {
      var rows = data.rows, tot = { students: 0, teachers: 0, admins: 0, others: 0, ed: 0 };
      rows.forEach(function (r) { POPF.forEach(function (f) { tot[f[0]] += Number(r.eff[f[0]]) || 0; }); if (r.edited) tot.ed++; });
      var all = tot.students + tot.teachers + tot.admins + tot.others;
      function k(l, v, s) { return h('div', { class: 'kpi' }, h('div', { class: 'lb' }, l), h('div', { class: 'v' }, num(v)), h('div', { class: 's' }, s || '')); }
      sumBox.replaceChildren(h('div', { class: 'grid strip', style: 'margin-bottom:12px;display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr))' }, k('Projects', rows.length, num(tot.ed) + ' edited by the team'), k('Students', tot.students, 'Target base for Enrichment'), k('Teachers', tot.teachers, 'Target base for eLearning'), k('All staff', tot.teachers + tot.admins + tot.others, 'Teachers, admins, others. Target base for Accreditation'), k('All users', all, 'Students and staff')));
    }
    function draw() {
      var rows = data.rows.filter(function (r) { return (!st.sup || r.supervisor === st.sup) && (!st.country || r.country === st.country) && (!st.edited || r.edited || dirty[r.projectId]) && (!st.q || (r.name + ' ' + r.gid + ' ' + r.projectId).toLowerCase().indexOf(st.q.toLowerCase()) >= 0); });
      var key = st.sort.k, dir = st.sort.dir;
      rows.sort(function (a, b) { var x = key === 'all' ? allOf(a) : POPF.some(function (f) { return f[0] === key; }) ? eff(a, key) : a[key], y = key === 'all' ? allOf(b) : POPF.some(function (f) { return f[0] === key; }) ? eff(b, key) : b[key]; return dir * (typeof x === 'number' && typeof y === 'number' ? x - y : String(x == null ? '' : x).localeCompare(String(y == null ? '' : y), undefined, { numeric: true })); });
      shown = rows; var per = perOf(st), pg = rows.slice((st.page - 1) * per, st.page * per);
      function th(l, k) { var on = st.sort.k === k; return h('th', { class: 'sortable' + (on ? ' sorted' + (dir < 0 ? ' desc' : '') : ''), onclick: function () { st.sort = on ? { k: k, dir: -dir } : { k: k, dir: 1 }; st.page = 1; draw(); } }, l, h('span', { class: 'arr' }, '↑')); }
      function cellIn(r, f) {
        var can = data.canEdit && r.canEdit, v = eff(r, f);
        if (!can) return h('td', {}, num(v));
        var inp = h('input', { type: 'number', min: 0, step: 1, value: v, class: 'cpin' + (dirty[r.projectId] && dirty[r.projectId][f] !== undefined ? ' dirty' : ''), title: 'CRM: ' + num(r.crm[f]), 'aria-label': f + ' for ' + r.name, oninput: function () {
          var n = inp.value === '' ? NaN : Number(inp.value), d = dirty[r.projectId] = dirty[r.projectId] || {};
          if (isNaN(n) || n === r.eff[f]) { delete d[f]; inp.classList.remove('dirty'); } else { d[f] = n; inp.classList.add('dirty'); }
          if (!Object.keys(d).length) delete dirty[r.projectId];
          var tr = inp.closest('tr'); if (tr) tr.querySelector('.cpall').textContent = num(allOf(r)); paintBar();
        } });
        return h('td', {}, inp);
      }
      var head = h('tr', {}, th('Project', 'name'), th('Supervisor', 'supervisor'), th('Group ID', 'gid'), th('Country', 'country'), th('Students', 'students'), th('Teachers', 'teachers'), th('Admins', 'admins'), th('Others', 'others'), th('All users', 'all'), h('th', {}, 'Source'));
      var body = h('tbody', {}, pg.length ? pg.map(function (r) {
        var src = r.edited ? h('span', { class: 'edtag', title: 'Edited by ' + (r.updatedBy || '') + ' on ' + String(r.updatedAt || '').slice(0, 10) }, 'Edited') : h('span', { class: 'sub' }, 'CRM');
        var reset = r.edited && data.canEdit && r.canEdit ? h('button', { class: 'btn', style: 'margin-inline-start:6px;padding:2px 8px', title: 'Go back to the CRM numbers', onclick: function () { review([{ projectId: r.projectId, reset: true }]); } }, 'Reset') : null;
        return h('tr', {}, h('td', {}, r.name), h('td', {}, r.supervisor), h('td', { class: 'nw' }, r.gid), h('td', {}, r.country), POPF.map(function (f) { return cellIn(r, f[0]); }), h('td', { class: 'cpall' }, num(allOf(r))), h('td', { class: 'nw' }, src, reset));
      }) : [h('tr', {}, h('td', { colspan: 10, class: 'empty' }, 'No projects match the filters.'))]);
      tblBox.replaceChildren(h('div', { class: 'tw' }, h('table', {}, h('thead', {}, head), body)), pager(st, rows.length, per, draw));
    }
    // ----- review dialog (used by inline edits, resets and Excel upload)
    function review(rows) {
      var m = modal(h('div', {}, h('h3', {}, 'Checking changes...'), skeleton()));
      api('saveClientPop', { rows: rows, dryRun: true }).then(function (res) {
        var ch = res.changes, rej = res.rejected, mini = { students: 'Students', teachers: 'Teachers', admins: 'Admins', others: 'Others' };
        var list = h('div', { class: 'tw', style: 'max-height:42vh' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Project'), h('th', {}, 'Field'), h('th', {}, 'Now'), h('th', {}, 'New'))), h('tbody', {}, ch.length ? [].concat.apply([], ch.map(function (c) { return c.diff.map(function (d, i) { return h('tr', {}, h('td', {}, i ? '' : c.name + (c.reset ? ' (reset to CRM)' : '')), h('td', {}, mini[d.field]), h('td', {}, num(d.from)), h('td', { style: 'font-weight:600' }, num(d.to))); }); })) : [h('tr', {}, h('td', { colspan: 4, class: 'empty' }, 'No differences found.'))])));
        var go = h('button', { class: 'btn p', disabled: !!(!ch.length || (rej.length && S.user && S.user.role === 'PS Supervisor' && rej.some(function (x) { return x.reason === 'Not one of your schools'; }))), onclick: function () {
          go.disabled = true; go.textContent = 'Saving...';
          api('saveClientPop', { rows: rows }).then(function (r2) { m.remove(); toast(r2.saved + ' project' + (r2.saved > 1 ? 's' : '') + ' updated'); dirty = {}; return load('clientPop', 'clientPop', {}, true); }).then(function (d) { data = d; paintSum(); paintBar(); draw(); }).catch(function (e) { toast(e.message, true); go.disabled = false; go.textContent = 'Confirm and save'; });
        } }, 'Confirm and save');
        m.querySelector('.card').replaceChildren(h('button', { class: 'mx', type: 'button', 'aria-label': 'Close', onclick: function () { m.remove(); } }, '×'), h('div', {}, h('h3', {}, 'Review changes'),
          h('p', { class: 'sub' }, ch.length + ' project' + (ch.length === 1 ? '' : 's') + ' will change, ' + res.unchanged + ' unchanged' + (rej.length ? ', ' + rej.length + ' skipped.' : '.')), list,
          rej.length ? h('div', { style: 'margin-top:10px' }, h('b', {}, 'Skipped rows'), h('ul', { class: 'sub', style: 'max-height:120px;overflow:auto;margin:4px 0 0 16px' }, rej.slice(0, 30).map(function (x) { return h('li', {}, (x.name || x.projectId) + ': ' + x.reason); }))) : null,
          h('div', { style: 'display:flex;gap:8px;justify-content:flex-end;margin-top:12px' }, h('button', { class: 'btn', onclick: function () { m.remove(); } }, 'Cancel'), go)));
      }).catch(function (e) { m.remove(); toast(e.message, true); });
    }
    // ----- Excel / CSV
    function sheetRows(r) { return r.map(function (x) { return { 'Project ID': x.projectId, 'Project Name': x.name, Supervisor: x.supervisor, 'Group ID': x.gid, Students: x.eff.students, Teachers: x.eff.teachers, Admins: x.eff.admins, Others: x.eff.others, 'All users (calculated)': x.eff.students + x.eff.teachers + x.eff.admins + x.eff.others, 'CRM Students': x.crm.students, 'CRM Teachers': x.crm.teachers, 'CRM Admins': x.crm.admins }; }); }
    function readFile(file) {
      return loadScript('vendor/xlsx.mini.min.js').then(function () { return file.arrayBuffer(); }).then(function (buf) {
        var wb = XLSX.read(buf, { type: 'array' }), ws = wb.Sheets[wb.SheetNames[0]], raw = XLSX.utils.sheet_to_json(ws, { defval: '' }), out = [];
        raw.forEach(function (x) {
          var k = {}; Object.keys(x).forEach(function (c) { k[String(c).toLowerCase().replace(/[^a-z]/g, '')] = x[c]; });
          var id = String(k.projectid || '').trim(); if (!id) return;
          var o = { projectId: id }; POPF.forEach(function (f) { var v = k[f[0]]; o[f[0]] = v === '' || v == null ? '' : String(v).replace(/,/g, '').trim(); }); out.push(o);
        });
        if (!out.length) throw new Error('No rows with a Project ID were found. Download the current sheet and keep its column names.');
        return out;
      });
    }
    var fileIn = h('input', { type: 'file', accept: '.xlsx,.xls,.csv', style: 'display:none', onchange: function () { var f = fileIn.files[0]; fileIn.value = ''; if (!f) return; readFile(f).then(review).catch(function (e) { toast(e.message, true); }); } });
    var acts = [h('button', { class: 'btn', title: 'Every project that matches the filters, with the current numbers', onclick: function () { if (!data) return; xlsx(sheetRows(shown), 'client-data'); } }, 'Download Excel (filtered)'),
      h('button', { class: 'btn', onclick: function () { if (!data) return; csv(sheetRows(shown), 'client-data'); } }, 'CSV'),
      h('button', { class: 'btn p', onclick: function () { if (data && !data.canEdit) return toast('Your role is view only', true); fileIn.click(); } }, 'Upload changes'), fileIn];
    box.appendChild(head(t('clients'), 'Number of students, teachers, admins and others for each CRM project. Targets, coverage and the Presentations page use these numbers. The measured user counts on the platform pages come from the weekly exports and are not changed here.', acts));
    box.appendChild(sumBox); box.appendChild(bar);
    load('clientPop', 'clientPop').then(function (d) {
      ph.remove(); data = d; function uniq(k) { return Object.keys(d.rows.reduce(function (a, r) { if (r[k]) a[r[k]] = 1; return a; }, {})).sort(); }
      var q = h('input', { placeholder: 'Search project, group ID or project ID', value: st.q, oninput: function () { st.q = q.value; st.page = 1; draw(); } });
      var fs = h('select', { onchange: function () { st.sup = fs.value; st.page = 1; draw(); } }, h('option', { value: '' }, 'All supervisors'), uniq('supervisor').map(function (v) { return h('option', { value: v, selected: st.sup === v }, v); }));
      var fc = h('select', { onchange: function () { st.country = fc.value; st.page = 1; draw(); } }, h('option', { value: '' }, 'All countries'), uniq('country').map(function (v) { return h('option', { value: v, selected: st.country === v }, v); }));
      var fe = h('label', { class: 'sub', style: 'display:inline-flex;gap:6px;align-items:center' }, h('input', { type: 'checkbox', checked: st.edited, onchange: function () { st.edited = fe.querySelector('input').checked; st.page = 1; draw(); } }), 'Edited only');
      box.insertBefore(h('div', { class: 'filters' }, q, fs, fc, fe), cardEl); paintSum(); paintBar(); draw();
    }).catch(fail(box, ph));
    box.appendChild(cardEl);
  };

    // ---------- v3.23: School Groups (who looks after each school group). Manager and above; Executive can look but not change.
  PAGES.groups = function (box) {
    var st = S.grp = S.grp || { page: 1, q: '', status: '', sup: '', country: '', sort: { k: 'users', dir: -1 } }, sel = {}, data = null;
    box.appendChild(head(t('groups'), 'Every school group on the platforms and the supervisor who looks after it. Assign one or many groups at once.', [filteredExport(function () { return S.grpRows || []; }, 'school-groups'), h('button', { class: 'btn', onclick: function () { S.cache.groups = null; render(); } }, 'Refresh')]));
    var ph = skeleton(); box.appendChild(ph);
    var filt = h('div', { class: 'card fgrid' }), bar = h('div', { class: 'gbar' }), holder = h('div', { class: 'card' }), pg = h('div', {}), note = h('p', { class: 'sub', style: 'margin:8px 2px' });
    function rowsNow() {
      var q = st.q.trim().toLowerCase();
      var list = data.groups.filter(function (g) { return (!st.status || g.source === st.status) && (!st.sup || g.supervisor === st.sup) && (!st.country || g.country === st.country) && (!q || [g.gid, g.gname, g.country, g.supervisor, g.crmOwners.join(' ')].join(' ').toLowerCase().indexOf(q) >= 0); });
      var so = st.sort, re = /^-?\d+(\.\d+)?$/;
      return list.sort(function (a, b) { var x = a[so.k] == null ? '' : String(a[so.k]), y = b[so.k] == null ? '' : String(b[so.k]); return so.dir * (re.test(x) && re.test(y) ? parseFloat(x) - parseFloat(y) : x.localeCompare(y)); });
    }
    function chosen() { return Object.keys(sel); }
    function paintBar(list) {
      var n = chosen().length;
      if (!data.canEdit) { bar.replaceChildren(h('span', { class: 'sub', style: 'margin:0' }, 'View only for your role.')); return; }
      var pick = h('select', { 'aria-label': 'Supervisor', class: 'viewas' }, h('option', { value: '' }, 'Choose supervisor'), data.supervisors.map(function (x) { return h('option', { value: x }, x); }), h('option', { value: '__clear__' }, 'Clear manual assignment (use the CRM)'));
      var go = h('button', { class: 'btn p', disabled: !n, onclick: function () { apply(pick.value); } }, n ? 'Assign ' + n + ' group' + (n > 1 ? 's' : '') : 'Assign');
      pick.addEventListener('change', function () { go.disabled = !n || !pick.value; }); go.disabled = true;
      bar.replaceChildren.apply(bar, [h('span', { class: 'sub', style: 'margin:0' }, n + ' selected'), pick, go,
        h('button', { class: 'btn', onclick: function () { list.forEach(function (g) { sel[g.gid] = 1; }); draw(); } }, 'Select all ' + list.length + ' filtered'), n ? h('button', { class: 'btn', onclick: function () { sel = {}; draw(); } }, 'Clear selection') : null].filter(Boolean));
    }
    function apply(v) {
      var ids = chosen(), name = v === '__clear__' ? '' : v; if (!ids.length || (!v)) return;
      var ok = window.confirm((name ? 'Assign ' + ids.length + ' group(s) to ' + name + '?' : 'Remove the manual assignment of ' + ids.length + ' group(s)? They go back to the CRM owner.') + '\n\n' + data.pipelineNote);
      if (!ok) return;
      api('saveGroupAssign', { gids: ids, supervisor: name }).then(function (r) { toast(r.changed + ' group(s) now ' + (name ? 'assigned to ' + name : 'on the CRM owner')); sel = {}; S.cache.groups = null; S.cache.notif = null; render(true); }).catch(function (e) { toast(e.message, true); });
    }
    var SRC = { Manual: 'blue', CRM: 'ok', Shared: 'warn', Unmapped: 'warn' };
    function draw() {
      var list = rowsNow(); S.grpRows = list.map(function (g) { return { 'Group ID': g.gid, 'Group': g.gname, Country: g.country, Supervisor: g.supervisor, Source: g.source, 'CRM owners': g.crmOwners.join(' / '), Users: g.users, Schools: g.schools, Platforms: g.platforms }; });
      var size = perOf(st), pages = Math.max(1, Math.ceil(list.length / size)); if (st.page > pages) st.page = pages;
      var part = list.slice((st.page - 1) * size, st.page * size), cols = [];
      if (data.canEdit) {
        var all = h('input', { type: 'checkbox', style: 'width:auto', title: 'Select all on this page', checked: part.length > 0 && part.every(function (g) { return sel[g.gid]; }), onchange: function () { part.forEach(function (g) { if (all.checked) sel[g.gid] = 1; else delete sel[g.gid]; }); draw(); } });
        cols.push({ h: all, f: function (g) { return h('input', { type: 'checkbox', style: 'width:auto', 'aria-label': 'Select ' + g.gname, checked: !!sel[g.gid], onclick: function (e) { e.stopPropagation(); }, onchange: function (e) { if (e.target.checked) sel[g.gid] = 1; else delete sel[g.gid]; paintBar(list); } }); } });
      }
      cols = cols.concat([{ h: 'Group', k: 'gname' }, { h: 'ID', k: 'gid' }, { h: 'Country', k: 'country' }, { h: 'Supervisor', k: 'supervisor', f: function (g) { return h('b', {}, g.supervisor); } },
        { h: 'Source', k: 'source', f: function (g) { return h('span', { class: 'tag ' + (SRC[g.source] || ''), title: g.source === 'Manual' ? 'Set here or in Group_Overrides. Wins over the CRM.' : g.source === 'CRM' ? 'One owner in the CRM.' : g.source === 'Shared' ? 'More than one CRM owner: ' + g.crmOwners.join(', ') : 'No owner in the CRM yet.' }, g.source); } },
        { h: 'Users', k: 'users' }, { h: 'Schools', k: 'schools' }, { h: 'Platforms', k: 'platforms' }]);
      paintBar(list);
      holder.replaceChildren(table(cols, part, null, { sort: st.sort, onSort: function (c) { if (!c.k) return; st.sort = st.sort.k === c.k ? { k: c.k, dir: -st.sort.dir } : { k: c.k, dir: 1 }; st.page = 1; draw(); } }));
      pg.replaceChildren(pager(st, list.length, size, draw));
      var un = data.groups.filter(function (g) { return g.source === 'Unmapped' || g.source === 'Shared'; }).length;
      note.textContent = list.length + ' of ' + data.groups.length + ' groups shown. ' + un + ' need an owner or a decision (Unmapped or Shared). ' + data.pipelineNote;
    }
    function filters() {
      var uniq = function (k) { var m = {}; data.groups.forEach(function (g) { if (g[k]) m[g[k]] = 1; }); return Object.keys(m).sort(); };
      function opt(key, label, vals, all) { var el = h('select', { onchange: function () { st[key] = el.value; st.page = 1; draw(); } }, h('option', { value: '' }, all), vals.map(function (v) { return h('option', { value: v, selected: st[key] === v }, v); })); return h('label', { class: 'ff' }, h('span', {}, label), el); }
      var q = h('input', { type: 'text', placeholder: 'Group name, ID, supervisor...', value: st.q, oninput: function () { st.q = q.value; st.page = 1; draw(); } });
      filt.replaceChildren(h('label', { class: 'ff' }, h('span', {}, 'Search'), q), opt('status', 'Source', ['Manual', 'CRM', 'Shared', 'Unmapped'], 'All'), opt('sup', 'Supervisor', uniq('supervisor'), 'All supervisors'), opt('country', 'Country', uniq('country'), 'All countries'));
    }
    api('groupsAdmin').then(function (d) { ph.remove(); data = d; filters(); box.appendChild(filt); box.appendChild(h('div', { style: 'margin:10px 0' }, bar)); box.appendChild(holder); box.appendChild(pg); box.appendChild(note); draw(); }).catch(fail(box, ph));
  };

  // ---------- v2.4: Training Requests page (session record, enforced steps, history, notifications)
  var REQ_REQUIRES = { 'Rejected': ['_note'], 'Under review': ['trainer'], 'Scheduled': ['meetingLink', 'inviteSent'], 'Delivered': ['actualAttendees'], 'Closed': ['surveyDone'] };
  var SESSION_UI = [['meetingLink', 'Meeting link (the join link attendees use)', 'url'], ['inviteSent', 'Calendar invite sent to Mahmoud Serag and Dr. Reham', 'check'], ['recordingNote', 'Recording note (where it is saved, or why it was not recorded)', 'note'], ['actualAttendees', 'Actual attendees', 'number'], ['surveyDone', 'Survey filled in during the session and followed up', 'check']];
  var REQ_FIELD_NAME = { trainer: 'Trainer' };
  /** What the supervisor still has to enter before the request can move on. The request simply stays where it is until this list is empty. */
  var NEXT_STEP = { 'Approved': 'Scheduled', 'Scheduled': 'Delivered', 'Delivered': 'Closed' }, SHORT = { meetingLink: 'meeting link', inviteSent: 'invite sent', actualAttendees: 'actual attendees', surveyDone: 'survey follow-up' };
  function pendingItems(r) {
    var nx = NEXT_STEP[r.status]; if (!nx) return [];
    return (REQ_REQUIRES[nx] || []).filter(function (k) { var v = r[k]; return k === 'inviteSent' || k === 'surveyDone' ? v !== 'Yes' : k === 'actualAttendees' ? !(Number(v) >= 1) : String(v == null ? '' : v).trim() === ''; }).map(function (k) { return SHORT[k] || k; });
  }
  var REQ_LABELS = [['client', 'Client'], ['clientType', 'Client type'], ['country', 'Country'], ['audience', 'Audience'], ['attendees', 'Expected attendees'], ['mode', 'Delivery mode'], ['language', 'Language'], ['preferredStart', 'Preferred Training Date'], ['hours', 'Duration (hours)'], ['requestedBy', 'Requested by'], ['supervisor', 'Supervisor'], ['noticeOk', '72h and 3 working days notice met'], ['exceptionReason', 'Exception reason'], ['approver', 'Approver'], ['approvalNote', 'Approval note'], ['createdAt', 'Created'], ['updatedAt', 'Last update']];
  var ACT_LABEL = { trainer_set: 'Trainer chosen', request_created: 'Request created', request_updated: 'Request edited', session_updated: 'Session details updated' };
  function linkOrText(v) { v = v == null ? '' : String(v); return /^https:\/\//i.test(v) ? h('a', { href: v, target: '_blank', rel: 'noopener noreferrer' }, v.length > 48 ? v.slice(0, 45) + '...' : v) : v; }
  /** Trainers to choose from (Config key trainers, or the active Admins). Loaded once per sign in; supervisors can read it too, they choose the trainer on the request. */
  function loadTrainers() {
    if (lvl() < 40) return Promise.resolve([]);
    if (S.trainerList) return Promise.resolve(S.trainerList);
    return api('trainers').then(function (l) { S.trainerList = l || []; return S.trainerList; }).catch(function () { return []; });
  }
  /** Reminder list for trainers. Ticks are kept on this device only, per request when it is opened from one. */
  var CHECK_STEPS = [
    ['Before the session', ['Confirm the date, time and language with the client', 'Prepare the session: agenda, slides and a working demo environment', 'Review the training material', 'Check that the meeting link works and the calendar invite reached Mahmoud Serag and Dr. Reham', 'Keep the attendance form and the survey link at hand (both are in the Session forms box on this page)']],
    ['During the session', ['Start the recording (with the client\u2019s agreement)', 'Share the attendance form link in the chat at the start', 'Cover the agenda and leave time for questions', 'Share the survey link in the chat and give attendees a few minutes to fill it in before the session ends']],
    ['After the session', ['Follow up on the survey: remind attendees who have not filled it in and check the number of responses', 'Save the recording and write where it is saved in the Recording note', 'Enter the actual number of attendees on the request and move it to Delivered', 'Move it to Closed once the survey is followed up. The Training Unit marks it Completed as the final step once everything is done']]
  ];
  function checklist(r) {
    var key = 'psh.chk.' + (r ? r.id : 'general'), done = {};
    try { done = JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) { done = {}; }
    function save() { try { localStorage.setItem(key, JSON.stringify(done)); } catch (e) { } }
    var count = h('span', { class: 'sub', style: 'margin:0' });
    var boxes = [];
    function tally() { var n = boxes.filter(function (b) { return b.checked; }).length; count.textContent = n + ' of ' + boxes.length + ' done'; }
    var groups = CHECK_STEPS.map(function (g, gi) {
      return h('div', { style: 'margin-top:12px' }, h('h4', {}, g[0]), g[1].map(function (t, ti) {
        var id = gi + '.' + ti, b = h('input', { type: 'checkbox', style: 'width:auto', checked: !!done[id], onchange: function () { done[id] = b.checked; save(); tally(); } }); boxes.push(b);
        return h('label', { style: 'display:flex;gap:10px;align-items:flex-start;font-weight:400;margin:6px 0;cursor:pointer' }, b, h('span', {}, t));
      }));
    });
    var links = h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:12px' }, CFG.ATTENDANCE_URL ? h('a', { class: 'btn', href: CFG.ATTENDANCE_URL, target: '_blank', rel: 'noopener noreferrer' }, 'Open attendance form') : null, CFG.SURVEY_URL ? h('a', { class: 'btn', href: CFG.SURVEY_URL, target: '_blank', rel: 'noopener noreferrer' }, 'Open survey') : null);
    var m = modal(h('div', { class: 'f' }, h('h3', {}, 'Trainer checklist' + (r ? ' \u00b7 ' + r.id : '')), h('p', { class: 'sub' }, 'A reminder for every session. Ticks are saved on this device only.'), links, groups,
      h('div', { style: 'margin-top:14px;display:flex;gap:8px;justify-content:space-between;align-items:center' }, count, h('span', { style: 'display:inline-flex;gap:8px' }, h('button', { class: 'btn', onclick: function () { done = {}; save(); boxes.forEach(function (b) { b.checked = false; }); tally(); } }, 'Clear ticks'), h('button', { class: 'btn p', onclick: function () { m.remove(); } }, 'Close')))));
    tally();
  }
  function formsPanel() {
    var sv = CFG.SURVEY_URL, at = CFG.ATTENDANCE_URL, kit = CFG.TRAINING_KIT_URL;
    function row(label, url, note, sheet) {
      return h('div', { class: 'frm' }, h('b', {}, label), url ? h('span', { style: 'display:inline-flex;gap:6px;flex-wrap:wrap' }, h('a', { class: 'btn p', href: url, target: '_blank', rel: 'noopener noreferrer' }, 'Open'), sheet && lvl() >= 40 ? h('a', { class: 'btn', href: sheet, target: '_blank', rel: 'noopener noreferrer', title: 'Excel responses, view only' }, 'View responses') : null, h('button', { class: 'btn', onclick: function () { if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { toast('Link copied'); }); } }, 'Copy link')) : h('span', { class: 'tag warn' }, 'Coming soon'), h('small', {}, note));
    }
    return h('div', { class: 'card rq-forms', style: 'margin-bottom:14px' }, h('h3', {}, 'Session forms and training kit'), h('p', { class: 'sub' }, 'Share the two forms with every session. Both are filled in during the session. Follow up on the survey after it. The training kit holds the material.'),
      h('div', { class: 'frmgrid' }, row('Attendance form', at, at ? 'Fill in during the session' : 'Will be added here soon. Until then, enter the actual number of attendees on the request.', CFG.ATTENDANCE_SHEET_URL), row('Session survey', sv, 'Attendees fill it in during the session. Follow up after it.', CFG.SURVEY_SHEET_URL), row('Classera PS Training Kit', kit, 'All training material on SharePoint, in one place.')));
  }
  /** v3.10: every column of the request can be shown. The default set is what people need day to day; the rest is one click away under Columns. */
  function fmtStart(r) { return String(r.preferredStart || '').replace('T', ' '); }
  var RQ_COLS = [
    { id: 'id', h: 'ID', k: 'id' }, { id: 'client', h: 'Client', k: 'client' }, { id: 'country', h: 'Country', k: 'country' }, { id: 'audience', h: 'Audience', k: 'audience' },
    { id: 'start', h: 'Preferred Training Date', k: 'preferredStart', f: fmtStart }, { id: 'hours', h: 'Hours', k: 'hours' }, { id: 'mode', h: 'Mode', k: 'mode' }, { id: 'language', h: 'Language', k: 'language' },
    { id: 'notice', h: '72h', k: 'noticeOk', f: function (r) { return h('span', { class: 'tag ' + (r.noticeOk === 'Yes' ? 'ok' : 'warn') }, r.noticeOk || ''); } },
    { id: 'att', h: 'Attendees (actual / expected)', k: 'attendees', f: function (r) { return (r.actualAttendees !== '' && r.actualAttendees != null ? r.actualAttendees : '-') + ' / ' + (r.attendees || '-'); } },
    { id: 'trainer', h: 'Trainer', k: 'trainer', f: function (r) { return r.trainer || h('span', { class: 'sub' }, '-'); } }, { id: 'supervisor', h: 'Supervisor', k: 'supervisor' },
    { id: 'status', h: 'Status', k: 'status', f: function (r) { return h('span', { class: 'tag blue' }, r.status); } },
    { id: 'attn', h: 'Attention', k: 'flag', f: function (r) { var p = pendingItems(r); return r.flag ? h('span', { class: 'tag warn' }, r.flag) : (p.length ? h('span', { class: 'tag', title: 'The supervisor still has to enter this before the request can move on' }, 'Pending: ' + p.join(', ')) : ''); } },
    { id: 'ctype', h: 'Client type', k: 'clientType', def: false }, { id: 'by', h: 'Requested by', k: 'requestedBy', def: false }, { id: 'created', h: 'Created', k: 'createdAt', def: false }, { id: 'updated', h: 'Last update', k: 'updatedAt', def: false },
    { id: 'approver', h: 'Approver', k: 'approver', def: false }, { id: 'exc', h: 'Exception reason', k: 'exceptionReason', def: false }, { id: 'survey', h: 'Survey followed up', k: 'surveyDone', def: false },
    { id: 'meet', h: 'Meeting link', k: 'meetingLink', def: false, f: function (r) { return linkOrText(r.meetingLink); } }
  ];
  function rqSort(list, so) {
    var re = /^-?\d+(\.\d+)?$/;
    return list.slice().sort(function (a, b) {
      var x = a[so.k] == null ? '' : String(a[so.k]).trim(), y = b[so.k] == null ? '' : String(b[so.k]).trim(), c = re.test(x) && re.test(y) ? parseFloat(x) - parseFloat(y) : x.localeCompare(y, undefined, { numeric: true, sensitivity: 'base' });
      return so.dir * c;
    });
  }
  /** v3.11: bulk status change (Admin and above) for the three routine steps. Preview first, then one call, then a result per request. */
  var BULK = { 'Requested': ['Under review', 'Move to Under review'], 'Under review': ['Approved', 'Approve'], 'Closed': ['Completed', 'Mark Completed'] };
  function bulkSkip(r, to) {
    if (to === 'Approved') { if (r.noticeOk === 'No') return 'short notice, approve it on its own'; if (r.flag) return r.flag; if (r.canApprove === false) return 'only Mahmoud Serag or Dr. Reham can approve'; }
    if (to === 'Completed' && r.canApprove === false) return 'only Mahmoud Serag or Dr. Reham can complete';
    if (to === 'Under review' && !String(r.trainer || '').trim()) return 'no trainer chosen yet';
    return '';
  }
  function bulkBar(rows, redraw) {
    var ids = Object.keys(S.rqSel), bar = h('div', { class: 'bulkbar' + (ids.length ? ' on' : '') });
    if (!ids.length || lvl() < 80) return bar;
    var sel = rows.filter(function (r) { return S.rqSel[r.id]; }), sts = {}; sel.forEach(function (r) { sts[r.status] = 1; });
    var keys = Object.keys(sts), one = keys.length === 1 ? keys[0] : '', act = BULK[one];
    bar.appendChild(h('b', {}, sel.length + ' selected'));
    if (act) bar.appendChild(h('button', { class: 'btn p', onclick: function () { bulkPreview(sel, act[0], redraw); } }, act[1] + ' (' + sel.length + ')'));
    else bar.appendChild(h('span', { class: 'sub', style: 'margin:0' }, keys.length > 1 ? 'Select requests with the same status (' + keys.join(', ') + ' selected).' : 'Bulk change is available for Requested, Under review and Closed requests.'));
    bar.appendChild(h('button', { class: 'btn', onclick: function () { S.rqSel = {}; redraw(); } }, 'Clear selection'));
    return bar;
  }
  function bulkPreview(sel, to, redraw) {
    if (sel.length > 25) { toast('Select 25 requests or fewer at a time', true); return; }
    var okList = sel.filter(function (r) { return !bulkSkip(r, to); }), skip = sel.filter(function (r) { return bulkSkip(r, to); }), note = h('input', { placeholder: 'Note for all (optional)' }), err = h('div', { class: 'err', style: 'color:var(--bad)' });
    var go = h('button', { class: 'btn p', disabled: !okList.length, onclick: function () {
      go.disabled = true; go.textContent = 'Working... this can take a few seconds per request';
      api('bulkStatus', { ids: okList.map(function (r) { return r.id; }), status: to, note: note.value }).then(function (res) { S.rqSel = {}; S.cache.requests = null; S.cache.notif = null; m.remove(); bulkResult(res); }).catch(function (e) { err.textContent = e.message; go.disabled = false; go.textContent = to + ' ' + okList.length; });
    } }, (to === 'Approved' ? 'Approve ' : 'Move ') + okList.length + (to === 'Approved' ? '' : ' to ' + to));
    var m = modal(h('div', { class: 'f' }, h('h3', {}, (to === 'Approved' ? 'Approve ' : 'Move ') + okList.length + ' request' + (okList.length === 1 ? '' : 's') + (to === 'Approved' ? '?' : ' to ' + to + '?')),
      h('p', { class: 'sub' }, 'Each request is checked on its own and recorded in its history. Nothing is changed until you confirm.'),
      okList.length ? h('ul', { class: 'bulklist' }, okList.map(function (r) { return h('li', {}, h('b', {}, r.id), ' ' + r.client + ' \u00b7 ' + fmtStart(r) + (r.trainer ? ' \u00b7 ' + r.trainer : '')); })) : h('p', { class: 'sub' }, 'Nothing can be changed in this selection.'),
      skip.length ? [h('h4', {}, 'Will be skipped (' + skip.length + ')'), h('ul', { class: 'bulklist skip' }, skip.map(function (r) { return h('li', {}, h('b', {}, r.id), ' ' + r.client + ': ' + bulkSkip(r, to)); }))] : null,
      note, err, h('div', { style: 'margin-top:14px;display:flex;gap:8px;justify-content:flex-end' }, h('button', { class: 'btn', onclick: function () { m.remove(); } }, 'Cancel'), go)));
  }
  function bulkResult(res) {
    var m = modal(h('div', { class: 'f' }, h('h3', {}, res.done + ' of ' + res.total + ' moved to ' + res.status), h('ul', { class: 'bulklist' }, res.results.map(function (r) { return h('li', {}, h('span', { class: 'tag ' + (r.ok ? 'ok' : 'warn') }, r.ok ? 'Done' : 'Not changed'), ' ', h('b', {}, r.id), ' ' + (r.client || '') + (r.ok ? '' : ': ' + r.message)); })),
      h('div', { style: 'margin-top:14px;display:flex;justify-content:flex-end' }, h('button', { class: 'btn p', onclick: function () { m.remove(); render(); } }, 'Close'))));
  }
  PAGES.requests = function (box) {
    box.appendChild(head(t('requests'), 'Request, 72-hour notice, approval, session, attendance, survey and certificate.', [h('button', { class: 'btn p', onclick: function () { requestForm(); } }, '+ New request'), h('button', { class: 'btn', onclick: function () { S.cache.requests = null; render(); } }, 'Refresh'), filteredExport(function () { return S.rqRows || []; }, 'requests', function () { return exportCols(S.rqRows || [], 'requests', RQ_COLS); }), h('button', { class: 'btn rq-check', onclick: function () { checklist(null); } }, 'Trainer checklist'), h('a', { class: 'btn rq-guide', href: '#/guide' }, 'Guide'), h('button', { class: 'btn', onclick: function () { startTour(true, REQ_TOUR); } }, 'Tour')]));
    box.appendChild(formsPanel());
    var ph = skeleton(); box.appendChild(ph);
    loadTrainers();
    var stale = !S.cache.requests || !S.reqAt || Date.now() - S.reqAt > 90000; // reuse the list for 90 seconds, so coming back to this page is instant
    load('requests', 'requests', null, stale).then(function (rows) {
      if (stale) S.reqAt = Date.now();
      ph.remove(); var statuses = Object.keys(FLOW), st = S.rq = S.rq || { page: 1, size: 100, sort: { k: 'id', dir: -1 }, q: '', status: '' };
      S.rqSel = S.rqSel || {}; var flow = h('div', { class: 'flow', role: 'list' }), tools = h('div', { class: 'rqtools' }), holder = h('div', { class: 'card holder-rq' }), top = h('div', {}), bottom = h('div', {});
      st.cf = st.cf || {}; // v3.29: per column value filters from the header menus
      function fv(c, r) { var v = r[c.k]; v = v == null ? '' : String(v).trim(); return /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : v; }
      function colOf(id) { return RQ_COLS.filter(function (c) { return c.id === id; })[0]; }
      function passes(r, skipId) { for (var id in st.cf) { if (id === skipId || !st.cf[id]) continue; var c = colOf(id); if (c && st.cf[id].indexOf(fv(c, r)) < 0) return false; } return true; }
      function baseOk(r) { var q = st.q.trim().toLowerCase(); return (!st.status || r.status === st.status) && (!q || [r.id, r.client, r.country, r.audience, r.supervisor, r.trainer, r.requestedBy, r.language, r.mode].join(' ').toLowerCase().indexOf(q) >= 0); }
      function filtered() { return rows.filter(function (r) { return baseOk(r) && passes(r); }); }
      var colFilt = {
        sel: st.cf,
        vals: function (c) {
          var m = {}, re = /^-?\d+(\.\d+)?$/; rows.forEach(function (r) { if (!baseOk(r) || !passes(r, c.id)) return; var v = fv(c, r); m[v] = (m[v] || 0) + 1; });
          return Object.keys(m).sort(function (a, b) { if (a === '' || b === '') return a === b ? 0 : (a === '' ? 1 : -1); return re.test(a) && re.test(b) ? parseFloat(a) - parseFloat(b) : a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }); }).map(function (v) { return { v: v, n: m[v] }; });
        },
        set: function (c, arr) { if (arr) st.cf[c.id] = arr; else delete st.cf[c.id]; st.page = 1; draw(); },
        sortBy: function (c, dir) { st.sort = { k: c.k, dir: dir }; st.page = 1; draw(); }
      };
      var clrBtn = h('button', { class: 'btn', style: 'display:none', onclick: function () { st.cf = colFilt.sel = {}; st.page = 1; draw(); } }, 'Clear column filters');
      function pagerBar(total, pages) {
        var from = total ? (st.page - 1) * st.size + 1 : 0, to = Math.min(total, st.page * st.size);
        return h('div', { class: 'rqpager' }, h('button', { class: 'btn', disabled: st.page <= 1, onclick: function () { st.page--; draw(); } }, '← Back'),
          h('span', { class: 'sub', style: 'margin:0' }, from + '-' + to + ' of ' + total + ' requests · page ' + st.page + ' of ' + pages),
          h('button', { class: 'btn', disabled: st.page >= pages, onclick: function () { st.page++; draw(); } }, 'Next →'));
      }
      function selCol(part) {
        var all = h('input', { type: 'checkbox', style: 'width:auto', title: 'Select all on this page', checked: part.length > 0 && part.every(function (r) { return S.rqSel[r.id]; }), onchange: function () { part.forEach(function (r) { if (all.checked) S.rqSel[r.id] = 1; else delete S.rqSel[r.id]; }); draw(); } });
        return { h: all, f: function (r) { return h('input', { type: 'checkbox', style: 'width:auto', checked: !!S.rqSel[r.id], 'aria-label': 'Select ' + r.id, onclick: function (e) { e.stopPropagation(); }, onchange: function (e) { if (e.target.checked) S.rqSel[r.id] = 1; else delete S.rqSel[r.id]; bulkRefresh(); } }); } };
      }
      function bulkRefresh() { var old = holder.querySelector('.bulkbar'); if (old) old.replaceWith(bulkBar(rows, draw)); else holder.insertBefore(bulkBar(rows, draw), holder.firstChild); }
      function drawFlow() {
        flow.replaceChildren.apply(flow, statuses.map(function (s2) { var n = rows.filter(function (r) { return r.status === s2; }).length; return h('div', { class: 'st' + (n ? ' has' : '') + (st.status === s2 ? ' on' : ''), role: 'listitem', tabindex: '0', title: 'Show only ' + s2, onclick: function () { st.status = st.status === s2 ? '' : s2; st.page = 1; drawFlow(); draw(); }, onkeydown: function (e) { if (e.key === 'Enter') { st.status = st.status === s2 ? '' : s2; st.page = 1; drawFlow(); draw(); } } }, h('b', {}, n), h('span', {}, s2)); }));
      }
      function draw() {
        var list = rqSort(filtered(), st.sort); S.rqRows = list; var pages = Math.max(1, Math.ceil(list.length / st.size)); if (st.page > pages) st.page = pages;
        S.rqNav = list.map(function (r) { return r.id; });
        var part = list.slice((st.page - 1) * st.size, st.page * st.size), cols = visibleCols('requests', RQ_COLS);
        if (lvl() >= 80) cols = [selCol(part)].concat(cols);
        var nf = Object.keys(st.cf).length; clrBtn.style.display = nf ? '' : 'none'; clrBtn.textContent = 'Clear column filters (' + nf + ')';
        holder.replaceChildren(bulkBar(rows, draw), table(cols, part, requestDetail, { filt: colFilt, onSort: function (c) { st.sort = st.sort.k === c.k ? { k: c.k, dir: -st.sort.dir } : { k: c.k, dir: 1 }; st.page = 1; draw(); }, sort: st.sort }));
        top.replaceChildren(pagerBar(list.length, pages)); bottom.replaceChildren(pages > 1 || list.length > 10 ? pagerBar(list.length, pages) : '');
      }
      var qIn = h('input', { type: 'search', class: 'rqsearch', placeholder: 'Search client, ID, country, supervisor, trainer...', value: st.q, 'aria-label': 'Search requests', oninput: function () { st.q = qIn.value; st.page = 1; draw(); } });
      var sizeSel = h('select', { class: 'viewas', 'aria-label': 'Rows per page', onchange: function () { st.size = Number(sizeSel.value); st.page = 1; draw(); } }, [25, 50, 75, 100, 200, 500].map(function (n) { return h('option', { value: n, selected: n === st.size }, n + ' per page'); }));
      tools.appendChild(qIn); tools.appendChild(sizeSel); tools.appendChild(colChooser('requests', RQ_COLS, draw)); tools.appendChild(clrBtn);
      drawFlow(); box.appendChild(flow); box.appendChild(tools); box.appendChild(top); box.appendChild(holder); box.appendChild(bottom); draw();
      if (S.openReq) { var id = S.openReq; S.openReq = null; var hit = rows.filter(function (r) { return r.id === id; })[0]; if (hit) requestDetail(hit); }
    }).catch(fail(box, ph));
  };

  var REQ_COUNTRIES = ['Saudi Arabia', 'Egypt', 'United Arab Emirates', 'Kuwait', 'Qatar', 'Bahrain', 'Oman', 'Jordan', 'Lebanon', 'Iraq', 'Palestine', 'Syria', 'Yemen', 'Sudan', 'Libya', 'Tunisia', 'Algeria', 'Morocco', 'Turkey', 'Pakistan', 'India', 'Other'];
  var REQ_ROLES = ['Teacher', 'Student', 'Parent', 'Principal / School Leader', 'School Admin', 'Academic Supervisor / Coordinator', 'Head of Department', 'Counselor', 'IT Admin', 'Group Admin'];
  function requestForm(edit) {
    var f = {}, OTHER = '__other__', isEdit = !!(edit && edit.id);
    function inp(k, label, type, opts) { var dv = isEdit && edit[k] != null ? String(edit[k]) : ''; if (k === 'preferredStart') dv = dv.replace(' ', 'T'); var el = opts ? h('select', {}, opts.map(function (o) { return h('option', { value: o, selected: dv === o }, o); })) : h('input', { type: type || 'text', value: dv }); f[k] = el; return [h('label', {}, label), el]; }
    var warn = h('div', { class: 'warnbox', style: 'display:none' }, 'Less than 72 hours notice. An exception reason is required.'), err = h('div', { class: 'err', style: 'color:var(--bad)' });
    var clientBox = h('div', {}, h('div', { class: 'sub' }, 'Loading clients...')), otherName = h('input', { placeholder: 'Type the new client or school name', style: 'display:none;margin-top:8px' });
    /* v3.22: the supervisor says whether the school is an existing client (pick from the CRM list) or a new client (type the name). */
    var ctVal = isEdit ? (edit.clientType || '') : '', ctRef = { q: null, cl: null }, clientList = null;
    function applyType() {
      var nw = ctVal === 'New';
      if (ctRef.q) { ctRef.q.style.display = nw ? 'none' : ''; ctRef.cl.style.display = nw ? 'none' : ''; }
      otherName.style.display = ctVal === 'New' || (ctVal === '' && clientList === null) ? '' : 'none';
      ctBtns.forEach(function (b) { var on = b.dataset.v === ctVal; b.classList.toggle('p', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      clientBox.style.display = ctVal ? '' : 'none';
    }
    var ctBtns = [['Existing', 'Existing client'], ['New', 'New client']].map(function (o) { return h('button', { type: 'button', class: 'btn', 'data-v': o[0], onclick: function () { ctVal = o[0]; applyType(); } }, o[1]); });
    var typeBox = h('div', {}, h('label', {}, 'Is this school an existing client or a new client?'), h('div', { style: 'display:flex;gap:8px;margin-top:4px' }, ctBtns));
    var have = isEdit ? String(edit.audience || '').split(',').map(function (x) { return x.trim(); }) : [], countryBox = h('div', {}), roleBoxes = REQ_ROLES.map(function (r) { return h('input', { type: 'checkbox', value: r, style: 'width:auto', checked: have.indexOf(r) >= 0 }); });
    var roleGrid = h('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:6px 14px;margin-top:4px' }, roleBoxes.map(function (c) { return h('label', { style: 'display:flex;align-items:center;gap:8px;font-weight:400;margin:0;cursor:pointer' }, c, c.value); }));
    function countrySelect(list) { var cur = f.country ? f.country.value : (isEdit ? edit.country : ''); if (cur && list.indexOf(cur) < 0) list = list.slice(0, -1).concat([cur, 'Other']); var el = h('select', {}, [h('option', { value: '' }, 'Select country')].concat(list.map(function (c) { return h('option', { value: c, selected: c === cur }, c); }))); f.country = el; countryBox.replaceChildren(h('label', {}, 'Country'), el); }
    countrySelect(REQ_COUNTRIES);
    load('clients', 'clients').then(function (all) {
      var names = {}, seen = {}; all.forEach(function (r) { if (r['Project Name']) names[r['Project Name']] = r.Country || ''; if (r.Country) seen[r.Country] = 1; });
      var list = Object.keys(names).sort(function (x, y) { return x.localeCompare(y); });
      var inList = isEdit && list.indexOf(edit.client) >= 0, cl = h('select', {}, [h('option', { value: '' }, 'Select client / school group')].concat(list.map(function (n) { return h('option', { value: n, selected: inList && n === edit.client }, n); }))); f.clientSel = cl; clientList = list; ctRef.cl = cl; if (isEdit && !inList) { otherName.value = edit.client || ''; if (!ctVal) ctVal = 'New'; } else if (isEdit && !ctVal) ctVal = 'Existing';
      var q = h('input', { placeholder: 'Search clients...', style: 'margin-bottom:6px' });
      q.addEventListener('input', function () { var v = q.value.toLowerCase(); Array.prototype.forEach.call(cl.options, function (o) { o.hidden = !!v && o.value !== OTHER && o.value !== '' && o.text.toLowerCase().indexOf(v) < 0; }); });
      var merged = REQ_COUNTRIES.slice(0, -1).concat(Object.keys(seen).filter(function (c) { return REQ_COUNTRIES.indexOf(c) < 0; })).sort(function (x, y) { return x.localeCompare(y); }).concat(['Other']); countrySelect(merged);
      cl.addEventListener('change', function () { var isO = cl.value === OTHER; otherName.style.display = isO ? '' : 'none'; if (!isO && names[cl.value]) { var c = names[cl.value]; if (merged.indexOf(c) >= 0) f.country.value = c; } });
      clientBox.replaceChildren(h('label', {}, ctVal === 'New' ? 'New client or school name' : 'Client / school group'), q, cl, otherName); ctRef.q = q; applyType();
    }).catch(function (e) { clientBox.replaceChildren(h('label', {}, 'Client / school group'), h('div', { class: 'sub' }, 'Client list unavailable: type the name'), otherName); ctVal = 'New'; applyType(); if (isEdit) otherName.value = edit.client || ''; f.clientSel = { value: OTHER }; });
    var trSelF = h('select', {}, h('option', { value: '' }, 'Choose trainer')), trBoxF = h('div', {}, h('label', {}, 'Trainer'), trSelF, h('small', { class: 'sub' }, 'Required before the manager review ends. Your direct manager can change it.'));
    loadTrainers().then(function (list) { var names = list.slice(), cur = isEdit ? String(edit.trainer || '') : ''; if (cur && names.indexOf(cur) < 0) names.push(cur); names.forEach(function (n) { trSelF.appendChild(h('option', { value: n, selected: n === cur }, n)); }); });
    var s1 = h('div', {}, h('h4', {}, 'Client'), typeBox, clientBox, h('div', { style: 'margin-top:10px' }, countryBox));
    var s2 = h('div', {}, h('h4', {}, 'Audience'), h('div', { class: 'two' }, h('div', {}, inp('attendees', 'Expected attendees', 'number')), h('div', {})), h('label', {}, 'Audience (select all that apply)'), roleGrid);
    var s3 = h('div', {}, h('h4', {}, 'Session'), h('div', { class: 'two' }, h('div', {}, inp('mode', 'Delivery mode', null, ['Online', 'On site'])), h('div', {}, inp('language', 'Language', null, ['Arabic', 'English']))),
      h('div', { class: 'two' }, h('div', {}, inp('preferredStart', 'Preferred Training Date', 'datetime-local')), h('div', {}, inp('hours', 'Duration (hours)', 'number'))), warn, inp('exceptionReason', 'Exception reason (only if less than 72 hours)'));
    var reviewBox = h('div', { class: 'dgrid' }), s4 = h('div', {}, h('h4', {}, isEdit ? 'Trainer' : 'Trainer and review'), trBoxF, isEdit ? null : h('p', { class: 'sub', style: 'margin:12px 0 4px' }, 'Check the details, then submit. Your manager reviews the request next.'), isEdit ? null : reviewBox);
    var stepsEl = [s1, s2, s3, s4], STEP_NAMES = ['Client', 'Audience', 'Session', 'Review'], cur = 0;
    var dots = h('div', { class: 'wizdots', role: 'list' }, STEP_NAMES.map(function (n, i) { return h('div', { class: 'wd', role: 'listitem' }, h('i', {}, String(i + 1)), h('span', {}, n)); }));
    var body = h('div', { class: 'f' }, h('h3', {}, isEdit ? 'Edit ' + edit.id : 'New training request'), isEdit ? h('p', { class: 'sub' }, 'Change what you need and save. The status and approval do not change.') : dots, stepsEl, err);
    function noticeLocal(d) { var now = new Date(), hrs = (d - now) / 36e5, wd = 0, t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()), end = new Date(d.getFullYear(), d.getMonth(), d.getDate()); for (t0.setDate(t0.getDate() + 1); t0 <= end; t0.setDate(t0.getDate() + 1)) { var g = t0.getDay(); if (g !== 5 && g !== 6) wd++; } return { ok: hrs >= 72 && wd >= 3, hrs: hrs, wd: wd }; }
    f.preferredStart.addEventListener('input', function () { var d = new Date(f.preferredStart.value); if (isNaN(d)) { warn.style.display = 'none'; return; } var n = noticeLocal(d); warn.textContent = 'Less than 72 hours and 3 working days notice (' + Math.max(0, Math.round(n.hrs)) + ' hours, ' + n.wd + ' working days; Friday and Saturday are the weekend). An exception reason is required.'; warn.style.display = n.ok ? 'none' : 'block'; });
    function clientName() { var cs = f.clientSel ? f.clientSel.value : ''; return ctVal === 'New' ? otherName.value.trim() : (cs === OTHER ? '' : cs); }
    function audienceVal() { return roleBoxes.filter(function (c) { return c.checked; }).map(function (c) { return c.value; }).join(', '); }
    /** One check per step, so the wizard stops on the step that has the problem. */
    function check(i) {
      if (i === 0) { if (!ctVal) return 'Choose existing client or new client'; if (!clientName()) return ctVal === 'New' ? 'Type the new client or school name' : 'Select the client from the list'; if (!f.country.value) return 'Select a country'; }
      if (i === 1) { if (!audienceVal()) return 'Select at least one audience role'; if (!(Number(f.attendees.value) >= 1)) return 'Enter the expected number of attendees'; }
      if (i === 2) { if (!f.preferredStart.value) return 'Preferred Training Date is required'; if (!(Number(f.hours.value) > 0)) return 'Enter the duration in hours'; }
      return '';
    }
    function review() {
      var rows = [['Client type', ctVal === 'New' ? 'New client' : 'Existing client'], ['Client', clientName()], ['Country', f.country.value], ['Audience', audienceVal()], ['Expected attendees', f.attendees.value], ['Mode', f.mode.value], ['Language', f.language.value], ['Preferred Training Date', String(f.preferredStart.value).replace('T', ' ')], ['Duration (hours)', f.hours.value], ['Trainer', trSelF.value || 'Not chosen yet']];
      reviewBox.replaceChildren.apply(reviewBox, rows.map(function (x) { return h('div', { class: 'dk' }, h('small', {}, x[0]), h('span', {}, x[1] || '-')); }));
    }
    var backB = h('button', { class: 'btn', type: 'button', onclick: function () { show(cur - 1); } }, 'Back'), nextB = h('button', { class: 'btn p', type: 'button', onclick: function () { var msg = check(cur); if (msg) { err.textContent = msg; return; } show(cur + 1); } }, 'Next'), saveB;
    function show(i) {
      cur = Math.max(0, Math.min(stepsEl.length - 1, i)); err.textContent = '';
      stepsEl.forEach(function (el, k) { el.style.display = isEdit || k === cur ? '' : 'none'; });
      if (isEdit) return;
      Array.prototype.forEach.call(dots.children, function (d, k) { d.classList.toggle('on', k === cur); d.classList.toggle('done', k < cur); if (k === cur) d.setAttribute('aria-current', 'step'); else d.removeAttribute('aria-current'); });
      backB.style.display = cur > 0 ? '' : 'none'; nextB.style.display = cur < stepsEl.length - 1 ? '' : 'none'; saveB.style.display = cur === stepsEl.length - 1 ? '' : 'none';
      if (cur === stepsEl.length - 1) review();
    }
    saveB = h('button', { class: 'btn p', type: 'button', onclick: function () {
      for (var i = 0; i < 3; i++) { var msg = check(i); if (msg) { show(i); err.textContent = msg; return; } }
      var rec = {}; ['attendees', 'mode', 'language', 'preferredStart', 'hours', 'exceptionReason', 'country'].forEach(function (k) { rec[k] = f[k].value; });
      rec.trainer = trSelF.value; rec.clientType = ctVal; rec.client = clientName(); rec.audience = audienceVal();
      if (isEdit) rec.id = edit.id;
      saveB.disabled = true;
      api('saveRequest', { record: rec }).then(function () { m.remove(); toast(isEdit ? 'Request updated' : 'Request created'); S.cache.requests = null; S.cache.notif = null; if (isEdit) S.openReq = edit.id; render(); }).catch(function (e) { saveB.disabled = false; err.textContent = e.message; });
    } }, isEdit ? 'Save changes' : 'Submit request');
    var m = modal(h('div', {}, body, h('div', { style: 'margin-top:14px;display:flex;gap:8px;justify-content:flex-end' }, h('button', { class: 'btn', type: 'button', onclick: function () { m.remove(); } }, 'Cancel'), backB, nextB, saveB)));
    applyType(); show(0);
  }
  function requestDetail(r) {
    var note = h('input', { placeholder: 'Note (needed to reject, optional otherwise)' }), err = h('div', { class: 'err', style: 'color:var(--bad)' }), canEdit = !ro() && (lvl() >= 80 || (lvl() >= 40 && ['Approved', 'Scheduled', 'Delivered'].indexOf(r.status) >= 0)), next = FLOW[r.status] || [], inputs = {}, pend = pendingItems(r);
        var sum = h('div', { class: 'dgrid' }, REQ_LABELS.filter(function (x) { return r[x[0]] !== '' && r[x[0]] != null; }).map(function (x) { return h('div', { class: 'dk' }, h('small', {}, x[1]), h('span', {}, x[0] === 'preferredStart' ? String(r[x[0]]).replace('T', ' ') : linkOrText(r[x[0]]))); }));
    var sess = h('div', { class: 'dgrid' }, SESSION_UI.map(function (x) {
      var k = x[0], v = r[k] == null ? '' : r[k], el;
      if (!canEdit) return h('div', { class: 'dk' }, h('small', {}, x[1]), h('span', {}, v === '' ? '-' : linkOrText(v)));
      if (x[2] === 'check') { el = h('input', { type: 'checkbox', style: 'width:auto', checked: v === 'Yes' }); inputs[k] = el; return h('label', { class: 'dk chk' }, el, x[1]); }
      el = h('input', { type: x[2] === 'number' ? 'number' : 'text', value: v, min: x[2] === 'number' ? '0' : null, maxlength: x[2] === 'note' ? '500' : null, placeholder: x[2] === 'url' ? 'https://...' : x[2] === 'note' ? 'For example: saved in Teams, 45 minutes' : '' }); inputs[k] = el; return h('div', { class: 'dk' }, h('small', {}, x[1]), el);
    }));
    var openStep = ['Requested', 'Under review'].indexOf(r.status) >= 0, canPick = ro() ? false : lvl() >= 80 ? next.length > 0 : (lvl() >= 60 && openStep);
    var trSel = null, trBox = h('div', { class: 'dk' }, h('small', {}, 'Trainer'), h('span', {}, r.trainer || '-'));
    if (canPick) {
      trSel = h('select', {}, h('option', { value: '' }, 'Select trainer'));
      trBox = h('div', { class: 'dk' }, h('small', {}, 'Trainer (needed before Under review)'), trSel);
      loadTrainers().then(function (list) {
        var names = list.slice(); if (r.trainer && names.indexOf(r.trainer) < 0) names.push(r.trainer);
        names.forEach(function (n) { trSel.appendChild(h('option', { value: n, selected: n === r.trainer }, n)); });
        if (!names.length) trBox.appendChild(h('small', {}, 'No trainers set up yet. Ask the Super Admin to add them in Config (key: trainers).'));
      });
    }
    var oldRec = r.recordingLink && !r.recordingNote ? h('div', { class: 'dk' }, h('small', {}, 'Recording (older link)'), h('span', {}, linkOrText(r.recordingLink))) : null;
    function collect() { var o = {}; Object.keys(inputs).forEach(function (k) { var e = inputs[k]; o[k] = e.type === 'checkbox' ? (e.checked ? 'Yes' : '') : e.value; }); if (trSel && lvl() >= 80) o.trainer = trSel.value; return o; }
    function moveFields() { return canEdit ? collect() : (trSel ? { trainer: trSel.value } : undefined); }
    var need = next.filter(function (st) { return REQ_REQUIRES[st]; }).map(function (st) { return st + ': ' + REQ_REQUIRES[st].map(function (k) { return k === '_note' ? 'a reason in the note' : (REQ_FIELD_NAME[k] || (SESSION_UI.filter(function (x) { return x[0] === k; })[0] || [k, k])[1]); }).join(', '); });
    var hist = h('div', { class: 'tl' }, h('div', { class: 'sub' }, 'Loading history...'));
    api('requestHistory', { id: r.id }).then(function (rows) {
      hist.replaceChildren.apply(hist, rows.length ? rows.map(function (x) { var d = new Date(x.at), lab = /^status_/.test(x.action) ? 'Moved to ' + x.action.slice(7) : (ACT_LABEL[x.action] || x.action); return h('div', { class: 'tli' }, h('i', {}), h('div', {}, h('b', {}, lab), h('small', {}, ' ' + (isNaN(d) ? x.at : d.toLocaleString()) + ' · ' + x.user), x.note ? h('div', { class: 'sub', style: 'margin:2px 0 0' }, x.note) : null)); }) : [h('div', { class: 'sub' }, 'No history recorded yet.')]);
    }).catch(function () { hist.replaceChildren(h('div', { class: 'sub' }, 'History is not available.')); });
    function done(msg) { S.cache.requests = null; S.cache.notif = null; S.openReq = r.id; m.remove(); toast(msg); render(); }
    var nav = S.rqNav || [], ni = nav.indexOf(r.id), all = S.cache.requests || [];
    function go(id) { var hit = all.filter(function (x) { return x.id === id; })[0]; if (hit) { m.remove(); requestDetail(hit); } }
    var navRow = ni >= 0 && nav.length > 1 ? h('div', { class: 'dnav' }, h('button', { class: 'btn', disabled: ni <= 0, title: ni > 0 ? nav[ni - 1] : '', onclick: function () { go(nav[ni - 1]); } }, '\u2190 Back'), h('span', { class: 'sub', style: 'margin:0' }, (ni + 1) + ' of ' + nav.length), h('button', { class: 'btn', disabled: ni >= nav.length - 1, title: ni < nav.length - 1 ? nav[ni + 1] : '', onclick: function () { go(nav[ni + 1]); } }, 'Next \u2192')) : null;
    var m = modal(h('div', { class: 'f dtl' }, navRow, h('h3', {}, r.id + ' · ' + r.client), h('p', { class: 'sub' }, h('span', { class: 'tag blue' }, r.status), ' ', r.flag ? h('span', { class: 'tag warn' }, r.flag) : null, r.canEdit ? [' ', h('button', { class: 'btn', style: 'margin-inline-start:8px', onclick: function () { m.remove(); requestForm(r); } }, 'Edit request')] : null, lvl() >= 40 ? [' ', h('button', { class: 'btn', style: 'margin-inline-start:6px', onclick: function () { checklist(r); } }, 'Trainer checklist')] : null),
      sum, h('h4', {}, 'Trainer and session record'), canEdit ? null : h('p', { class: 'sub' }, ['Requested', 'Under review'].indexOf(r.status) >= 0 ? 'The manager reviews the request and chooses the trainer, which is required to pass the review. The supervisor enters the session details after the final approval.' : 'The session details are locked. Only the Training Unit can change them.'), pend.length && canEdit ? h('p', { class: 'sub', style: 'color:var(--warn,#b45309)' }, 'Pending: the request stays at ' + r.status + ' until the supervisor adds ' + pend.join(', ') + '.') : null, h('div', { class: 'dgrid', style: 'margin-bottom:10px' }, trBox), sess, oldRec ? h('div', { class: 'dgrid' }, oldRec) : null,
      canEdit ? h('div', { style: 'margin:8px 0' }, h('button', { class: 'btn', onclick: function () { err.textContent = ''; api('saveSession', { id: r.id, fields: collect() }).then(function () { done('Session details saved'); }).catch(function (e) { err.textContent = e.message; }); } }, 'Save session details')) : (trSel ? h('div', { style: 'margin:8px 0' }, h('button', { class: 'btn', onclick: function () { err.textContent = ''; if (!trSel.value) { err.textContent = 'Select a trainer first'; return; } api('setTrainer', { id: r.id, trainer: trSel.value }).then(function () { done('Trainer saved'); }).catch(function (e) { err.textContent = e.message; }); } }, 'Save trainer')) : null),
      next.length ? [h('h4', {}, 'Move to'), note, err, h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px' }, next.map(function (s2) { var fin = s2 === 'Approved' || s2 === 'Completed' || (s2 === 'Rejected' && (r.status === 'Approved' || r.status === 'Scheduled')), canAp = r.canApprove === undefined ? lvl() >= 80 : r.canApprove, ok = !ro() && lvl() >= (NEEDS[s2] || 80) && (!fin || canAp); return h('button', { class: 'btn ' + (s2 === 'Rejected' ? 'd' : 'p'), disabled: !ok, title: ok ? '' : (fin ? 'Final approval: Mahmoud Serag or Dr. Reham' : 'Manager or above'), onclick: function () { err.textContent = ''; api('setRequestStatus', { id: r.id, status: s2, note: note.value, fields: moveFields() }).then(function () { done('Status: ' + s2); }).catch(function (e) { err.textContent = e.message; }); } }, s2); })),
        need.length ? h('p', { class: 'sub', style: 'margin-top:8px' }, 'Needed first: ' + need.join('. ')) : null] : h('p', { class: 'sub' }, 'No further steps.'),
      h('h4', {}, 'History'), hist,
      h('div', { style: 'margin-top:12px;display:flex;justify-content:' + (r.canDelete ? 'space-between' : 'flex-end') }, r.canDelete ? h('button', { class: 'btn d', title: 'Owner only: removes this request from the list', onclick: function () { m.remove(); deleteRequest(r); } }, 'Delete request') : null, h('button', { class: 'btn', onclick: function () { m.remove(); } }, 'Close'))));
  }
  /** v3.10: permanent delete, owner only. Typing the ID is the confirmation. The server keeps a copy of the record in the audit log. */
  function deleteRequest(r) {
    var inp = h('input', { placeholder: 'Type ' + r.id + ' to confirm', autocomplete: 'off' }), err = h('div', { class: 'err', style: 'color:var(--bad)' }), go = h('button', { class: 'btn d', disabled: true, onclick: function () { go.disabled = true; api('deleteRequest', { id: r.id, confirm: inp.value.trim() }).then(function () { S.cache.requests = null; S.cache.notif = null; m.remove(); toast(r.id + ' deleted'); render(); }).catch(function (e) { err.textContent = e.message; go.disabled = false; }); } }, 'Delete permanently');
    inp.addEventListener('input', function () { go.disabled = inp.value.trim().toUpperCase() !== String(r.id).toUpperCase(); });
    var m = modal(h('div', { class: 'f' }, h('h3', {}, 'Delete ' + r.id + '?'), h('p', { class: 'sub' }, r.id + ' \u00b7 ' + r.client + ' (' + r.status + ') will be removed from the requests list for everyone. A copy of the record is kept in the audit log. The ID is not reused.'), inp, err, h('div', { style: 'margin-top:14px;display:flex;gap:8px;justify-content:flex-end' }, h('button', { class: 'btn', onclick: function () { m.remove(); } }, 'Cancel'), go)));
    inp.focus();
  }

  /** The process guide inside the Hub: same site, so it always shows the latest published guide. */
  PAGES.guide = function (box) {
    box.appendChild(head('Training Requests guide', 'Step by step: how to request, approve, run and close a training session. English and Arabic.', [h('a', { class: 'btn', href: '#/requests' }, 'Back to Training Requests'), h('a', { class: 'btn', href: 'guides/training-requests.html', target: '_blank', rel: 'noopener' }, 'Open full page')]));
    var note = h('div', { class: 'applying', role: 'status' }, h('span', { class: 'spin' }), h('span', {}, 'Loading the guide...'));
    var fr = h('iframe', { class: 'evframe', src: 'guides/training-requests.html?embed=1', title: 'Training Requests guide', loading: 'eager', referrerpolicy: 'same-origin' });
    fr.addEventListener('load', function () { note.remove(); });
    box.appendChild(note); box.appendChild(fr);
  };
  PAGES.actions = function (box) {
    box.appendChild(head(t('actions'), 'Follow-up tasks assigned by managers and supervisors.', [ro() ? null : h('button', { class: 'btn p', onclick: function () { actionForm(); } }, '+ New action'), exportBtn('actions')]));
    var ph = skeleton(); box.appendChild(ph);
    load('actions', 'actions', null, true).then(function (rows) {
      ph.remove(); var today = new Date().toISOString().slice(0, 10);
      box.appendChild(h('div', { class: 'card' }, table([{ h: 'ID', k: 'id' }, { h: 'Title', k: 'title' }, { h: 'Assignee', k: 'assignee' }, { h: 'Related', f: function (r) { return (r.relatedType || '') + ' ' + (r.relatedId || ''); } }, { h: 'Due', f: function (r) { var late = r.status !== 'Done' && r.dueDate && r.dueDate < today; return h('span', { class: late ? 'tag bad' : '' }, r.dueDate || ''); } }, { h: 'Status', f: function (r) { return h('span', { class: 'tag ' + (r.status === 'Done' ? 'ok' : r.status === 'In progress' ? 'warn' : 'blue') }, r.status); } }], rows, function (r) { actionForm(r); })));
    }).catch(fail(box, ph));
  };
  function actionForm(rec) {
    rec = rec || {}; var f = {}; function inp(k, label, type, opts) { var el = opts ? h('select', {}, opts.map(function (o) { return h('option', { value: o, selected: rec[k] === o }, o); })) : h('input', { type: type || 'text', value: rec[k] || '' }); f[k] = el; return [h('label', {}, label), el]; }
    var err = h('div', { class: 'err', style: 'color:var(--bad)' });
    var m = modal(h('div', { class: 'f' }, h('h3', {}, rec.id ? 'Edit ' + rec.id : 'New action'), inp('title', 'Title'), lvl() >= 60 ? inp('assignee', 'Assignee (username)') : null, h('div', { class: 'two' }, h('div', {}, inp('relatedType', 'Related to', null, ['', 'Request', 'Client', 'Certificate'])), h('div', {}, inp('relatedId', 'Related ID'))), h('div', { class: 'two' }, h('div', {}, inp('dueDate', 'Due date', 'date')), h('div', {}, inp('status', 'Status', null, ['Open', 'In progress', 'Done']))), inp('note', 'Note'), err,
      h('div', { style: 'margin-top:14px;display:flex;gap:8px;justify-content:flex-end' }, h('button', { class: 'btn', onclick: function () { m.remove(); } }, 'Cancel'), h('button', { class: 'btn p', onclick: function () {
        var out = { id: rec.id }; Object.keys(f).forEach(function (k) { out[k] = f[k].value; }); if (!out.title) { err.textContent = 'Title is required'; return; }
        api('saveAction', { record: out }).then(function () { m.remove(); toast('Saved'); S.cache.actions = null; render(); }).catch(function (e) { err.textContent = e.message; });
      } }, 'Save'))));
  }

  /** v1.2: the whole Events dashboard (plans.classera.com/Events/) inside the hub. Same site, so it is always the live page, driven by events-tracker.xlsx. */
  PAGES.events = function (box) {
    var src = '/Events/', note = h('div', { class: 'applying', role: 'status' }, h('span', { class: 'spin' }), h('span', {}, 'Loading the Events dashboard...'));
    var fr = h('iframe', { class: 'evframe', src: src, title: 'Events dashboard', loading: 'eager', referrerpolicy: 'same-origin' });
    fr.addEventListener('load', function () { note.remove(); });
    box.appendChild(head(t('events'), 'AY26-27 programs and events: schedule, registrations, attendance and what needs attention. Live from the events tracker.', [h('a', { class: 'btn', href: src, target: '_blank', rel: 'noopener' }, 'Open in new tab')]));
    box.appendChild(note); box.appendChild(fr);
  };
  PAGES.reports = function (box) {
    box.appendChild(head(t('reports'), 'Performance across the Partner Success operation', [h('button', { class: 'btn', onclick: function () { window.print(); } }, t('print'))]));
    var ph = skeleton(); box.appendChild(ph);
    load('summary', 'summary').then(function (sum) {
      ph.remove(); box.appendChild(h('div', { class: 'grid g4' }, PATHS.map(function (p) {
        var r0 = sum.byPath.filter(function (x) { return x.path === p; })[0]; var tot = r0 ? Number(r0.valid) + Number(r0.expired) || 1 : 1;
        return h('div', { class: 'card' }, h('h3', {}, p + ' path'), h('div', { class: 'kpi' }, h('div', { class: 'v' }, r0 ? pct(r0.validPct) : '-')), h('div', { class: 'bar2' }, r0 ? [h('div', { class: 'ok', style: 'width:' + (Number(r0.valid) / tot * 100) + '%' }), h('div', { class: 'bad', style: 'width:' + (Number(r0.expired) / tot * 100) + '%' })] : null), h('p', { class: 'sub' }, r0 ? num(r0.valid) + ' valid, ' + num(r0.expired) + ' expired' : 'no data'));
      }))); box.appendChild(kpiCard(sum.kpi));
      var pathsSel = h('div', { class: 'card' }, h('h3', {}, 'Supervisor valid % by path'), table([{ h: 'Supervisor', k: 'supervisor' }, { h: 'Path', k: 'path' }, { h: 'People', f: function (r) { return num(r.people); } }, { h: 'Valid', f: function (r) { return num(r.valid); } }, { h: 'Expired', f: function (r) { return num(r.expired); } }, { h: 'Valid %', f: function (r) { return pct(r.validPct); } }], sum.bySupervisor.slice().sort(function (a, b) { return a.supervisor < b.supervisor ? -1 : 1; })));
      box.appendChild(pathsSel);
    }).catch(fail(box, ph));
  };

  /* ---------- Presentations: Programs Report generator (setup, preview, export). Engine lives in report.js. */
  function loadScript(src) { S.scripts = S.scripts || {}; if (S.scripts[src]) return S.scripts[src]; return S.scripts[src] = new Promise(function (ok, no) { function tag() { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { delete S.scripts[src]; no(new Error('Could not load ' + src)); }; document.head.appendChild(s); } if (!window.fetch) return tag(); fetch(src, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); }).then(function (t) { var s = document.createElement('script'); s.textContent = t + '\n//# sourceURL=' + src; document.head.appendChild(s); ok(); }).catch(tag); }); }
  function loadDeckEngine() { return loadScript('report-assets.js').then(function () { return loadScript('report.js'); }); }
  PAGES.deck = function (box) {
    var D = S.deck = S.deck || { step: 'setup', o: { scope: 'all', ay: '', from: '', to: '', programs: ['eLearning', 'Accreditation', 'Enrichment'], lang: 'en', targets: {}, pct: { eLearning: 0, Accreditation: 5, Enrichment: 2 }, contact: '', client: '', f: { groups: [] }, off: {}, edits: {} } };
    var o = D.o; try { var tg = JSON.parse(localStorage.getItem('psh.deck.targets') || '{}'); if (!Object.keys(o.targets).length) o.targets = tg; var pg0 = JSON.parse(localStorage.getItem('psh.deck.pct') || 'null'); if (pg0 && !D.pctLoaded) o.pct = Object.assign({}, o.pct, pg0); D.pctLoaded = true; } catch (e) { }
    var isAr = S.lang === 'ar';
    box.appendChild(head(t('deck'), 'Build a client-ready Programs Report from the Hub numbers. You preview it before anything is exported.', []));
    var ph = skeleton(); box.appendChild(ph);
    var ORD = ['eLearning', 'Accreditation', 'Enrichment'];
    function getData(ay) { return Promise.all(ORD.map(function (k) { return load('pf:' + k + ':' + (ay || ''), 'platfact', { platform: k, ay: ay || '' }).catch(function () { return null; }); })); }
    getData(o.ay).then(function (F) { ph.remove(); if (!F.some(Boolean)) throw new Error('No platform data has been loaded into the Hub yet.'); D.F = F; if (!o.ay) { var f0 = F.filter(Boolean)[0]; o.ay = f0.ay; } D.years = (F.filter(Boolean)[0] || {}).years || [o.ay]; if (D.years.indexOf(o.ay) < 0) D.years.unshift(o.ay); show(); }).catch(fail(box, ph));
    var area = h('div'); box.appendChild(area);
    function rowsOf(f) { return f ? f.rows.map(function (r) { return { ym: r[1], gid: String(r[2]), role: r[3], certified: r[4], passed: r[5], in_progress: r[6], inactive: r[7], not_started: r[8] }; }) : []; }
    function groupMap() { var g = {}; D.F.forEach(function (f) { if (f) Object.keys(f.groups).forEach(function (k) { g[k] = f.groups[k]; }); }); return g; }
    function monthsAll() { var m = {}; D.F.forEach(function (f) { rowsOf(f).forEach(function (r) { m[r.ym] = 1; }); }); return Object.keys(m).sort(); }
    /* ---- v3.24: population base per program from Client data (platfact returns pop per group) */
    var BASEDEF = { eLearning: { en: 'teachers', ar: 'معلم', f: [1] }, Accreditation: { en: 'staff members', ar: 'موظف', f: [1, 2, 3] }, Enrichment: { en: 'students', ar: 'طالب', f: [0] } };
    function popMap() { var m = {}; D.F.forEach(function (f) { if (f && f.pop) Object.keys(f.pop).forEach(function (g) { m[g] = f.pop[g]; }); }); return m; }
    function baseFor(k, gids) { if (o.scope === 'school') return 0; var pm = popMap(), n = 0, any = false; Object.keys(groupMap()).forEach(function (g) { if (gids && !gids[g]) return; var p = pm[g]; if (!p) return; any = true; BASEDEF[k].f.forEach(function (i) { n += Number(p[i]) || 0; }); }); return any ? n : 0; }
    function autoTarget(k, gids) { var b = baseFor(k, gids), p = Number(o.pct[k]) || 0; return b > 0 && p > 0 ? Math.round(b * p / 100) : 0; }
    function effTargets(gids) { var out = {}; ORD.forEach(function (k) { var man = Number(o.targets[k]) || 0; out[k] = man > 0 ? man : autoTarget(k, gids); }); return out; }
    function scopeGidsSafe() { try { return scopeInfo().gids; } catch (e) { return undefined; } }
    function show() { if (D.step === 'preview' && D.model) preview(); else setup(); }

    /* ---- step 1: setup */
    function setup() {
      D.step = 'setup'; var gm = groupMap(), months = monthsAll(), sups = {}, cts = {}; Object.keys(gm).forEach(function (k) { if (gm[k][2]) sups[gm[k][2]] = 1; if (gm[k][1]) cts[gm[k][1]] = 1; });
      sups = Object.keys(sups).sort(); cts = Object.keys(cts).sort(); if (!o.from || months.indexOf(o.from) < 0) o.from = months[0] || ''; if (!o.to || months.indexOf(o.to) < 0) o.to = months[months.length - 1] || '';
      var gopts = Object.keys(gm).map(function (k) { return gm[k][0] + ' (' + k + ')'; }).sort();
      var scopeSel = h('select', { onchange: function () { o.scope = scopeSel.value; setup(); } }, [['all', 'All my school groups'], ['sup', 'One supervisor'], ['country', 'One country'], ['groups', 'Specific school groups'], ['school', 'Schools inside one group']].map(function (x) { return h('option', { value: x[0], selected: o.scope === x[0] }, x[1]); }));
      var second = null;
      if (o.scope === 'sup') second = h('select', { onchange: function () { o.supv = this.value; setup(); } }, h('option', { value: '' }, 'Choose a supervisor'), sups.map(function (x) { return h('option', { value: x, selected: o.supv === x }, x); }));
      if (o.scope === 'country') second = h('select', { onchange: function () { o.country = this.value; setup(); } }, h('option', { value: '' }, 'Choose a country'), cts.map(function (x) { return h('option', { value: x, selected: o.country === x }, x); }));
      if (o.scope === 'groups') { var wrap = h('div'); second = multiSel(o.f.gw = { f: o.f }, 'groups', 'Groups', gopts, 'Choose school groups', function () { }); }
      var third = null;
      if (o.scope === 'school') {
        second = h('select', { onchange: function () { o.sgid = this.value; o.sids = []; setup(); } }, h('option', { value: '' }, 'Choose a school group'), Object.keys(gm).sort(function (a, b) { return String(gm[a][0]).localeCompare(String(gm[b][0])); }).map(function (k) { return h('option', { value: k, selected: o.sgid === k }, gm[k][0] + ' (' + k + ')'); }));
        if (o.sgid) { var L = D.schoolOpts && D.schoolOpts.gid === o.sgid ? D.schoolOpts.list : null;
          if (!L) { third = h('span', { class: 'sub' }, 'Loading schools...'); api('schoolList', { gids: [o.sgid] }).then(function (r) { D.schoolOpts = { gid: o.sgid, list: r.schools }; setup(); }).catch(function (e) { third.textContent = e.message; }); }
          else if (!L.length) third = h('span', { class: 'sub' }, 'No school level data for this group yet. Ask an admin to run the three build functions after deploying v3.25.');
          else { o.sf = { f: {} }; o.sf.f.schools = (o.sids || []).map(function (x) { var m = L.filter(function (z) { return z.sid === x; })[0]; return m ? m.name + ' (' + m.sid + ')' : null; }).filter(Boolean); third = multiSel(o.sf, 'schools', 'Schools', L.map(function (z) { return z.name + ' (' + z.sid + ')'; }), 'All schools of the group', function () { o.sids = (o.sf.f.schools || []).map(function (x) { return (x.match(/\((\d+)\)\s*$/) || [])[1]; }).filter(Boolean); }); }
        } }
      var schoolTbl = o.scope === 'groups' ? h('label', { style: 'display:flex;gap:6px;align-items:center' }, h('input', { type: 'checkbox', checked: !!o.schoolTable, onchange: function () { o.schoolTable = this.checked; } }), 'Add a school-by-school table (up to 10 groups)') : null;
      var ayS = h('select', { onchange: function () { o.ay = ayS.value; o.from = o.to = ''; ph2(); getData(o.ay).then(function (F) { D.F = F; setup(); }); } }, D.years.map(function (y) { return h('option', { value: y, selected: y === o.ay }, y); }));
      function ph2() { area.replaceChildren(skeleton()); }
      function monSel(k) { return h('select', { onchange: function () { o[k] = this.value; } }, months.map(function (m) { return h('option', { value: m, selected: m === o[k] }, monthLabel(m)); })); }
      var fromS = monSel('from'), toS = monSel('to');
      function preset(kind) { var last = months[months.length - 1], y = last.slice(0, 4), m = Number(last.slice(5, 7)); if (kind === 'ytd') o.from = months[0]; else if (kind === 'q') { var qs = y + '-' + ('0' + (Math.floor((m - 1) / 3) * 3 + 1)).slice(-2); o.from = months.filter(function (x) { return x >= qs; })[0] || months[0]; } else { o.from = months[Math.max(months.length - 3, 0)]; } o.to = last; setup(); }
      var prog = ORD.map(function (k) { return h('label', { style: 'display:flex;gap:6px;align-items:center' }, h('input', { type: 'checkbox', checked: o.programs.indexOf(k) >= 0, onchange: function () { o.programs = ORD.filter(function (p) { return p === k ? this.checked : o.programs.indexOf(p) >= 0; }, this); } }), k); });
      var langs = [['en', 'English'], ['ar', 'العربية (right to left)'], ['both', 'Bilingual (English with Arabic subtitles)']].map(function (x) { return h('label', { style: 'display:flex;gap:6px;align-items:center' }, h('input', { type: 'radio', name: 'dklang', value: x[0], checked: o.lang === x[0], onchange: function () { o.lang = x[0]; } }), x[1]); });
      var nameIn = h('input', { type: 'text', placeholder: 'Defaults from the scope', value: o.client || '', oninput: function () { o.client = this.value; } });
      var contactIn = h('input', { type: 'text', placeholder: 'Optional, shown on the closing slide', value: o.contact || '', oninput: function () { o.contact = this.value; } });
      var gSel = scopeGidsSafe(), tin = ORD.map(function (k) {
        var base = gSel === undefined ? baseFor(k, null) : baseFor(k, gSel), auto = autoTarget(k, gSel === undefined ? null : gSel), note = h('span', { class: 'sub', style: 'margin:0' });
        function paint() { var man = Number(o.targets[k]) || 0, p = Number(o.pct[k]) || 0; note.textContent = base > 0 ? 'Population ' + num(base) + ' ' + BASEDEF[k].en + (p > 0 ? ' x ' + p + '% = ' + num(Math.round(base * p / 100)) : '') + (man > 0 ? '. Using your manual target ' + num(man) + '.' : (p > 0 ? '. Used as the target.' : '. Enter a target % to compute a target.')) : 'No Client data numbers for this scope yet. Enter a target below, or fill the Client data page.'; }
        var pctIn = h('input', { type: 'number', min: 0, max: 100, step: 0.5, value: o.pct[k] || '', placeholder: '%', oninput: function () { o.pct[k] = Number(this.value) || 0; try { localStorage.setItem('psh.deck.pct', JSON.stringify(o.pct)); } catch (e) { } paint(); } });
        var manIn = h('input', { type: 'number', min: 0, placeholder: 'Auto', value: o.targets[k] || '', oninput: function () { o.targets[k] = Number(this.value) || 0; try { localStorage.setItem('psh.deck.targets', JSON.stringify(o.targets)); } catch (e) { } paint(); } });
        paint(); return h('div', { class: 'ff', style: 'grid-column:1/-1;border-top:1px solid var(--line);padding-top:8px' }, h('b', {}, k), h('div', { style: 'display:flex;gap:12px;flex-wrap:wrap;margin-top:4px' }, h('label', { class: 'ff', style: 'min-width:130px' }, h('span', {}, 'Target % of ' + BASEDEF[k].en), pctIn), h('label', { class: 'ff', style: 'min-width:170px' }, h('span', {}, 'Manual target (overrides)'), manIn)), note);
      });
      var fileBox = null;
      if (o.scope === 'school' && o.sgid && D.schoolOpts && D.schoolOpts.gid === o.sgid && D.schoolOpts.list.length && S.user && S.user.role !== 'Executive') {
        var fb = h('button', { class: 'btn', onclick: function () { downloadLearnerFile(fb); } }, 'Download learner file (Excel)');
        fileBox = h('div', { class: 'card', style: 'margin:14px 0 4px;border-style:dashed' }, h('b', {}, 'School learner file'), h('p', { class: 'sub', style: 'margin:4px 0 8px' }, 'An Excel file with the names and details of the learners in the schools chosen above, one sheet per program, ready to share with the school. It contains personal data, including students. National ID and mobile numbers are never included, and every download is logged.'), fb);
      }
      var err = h('p', { class: 'sub', style: 'color:var(--bad);margin:8px 0 0' });
      var go = h('button', { class: 'btn p', onclick: function () { go.disabled = true; err.textContent = ''; build().then(function () { D.step = 'preview'; preview(); }).catch(function (e) { err.textContent = e.message; }).then(function () { go.disabled = false; }); } }, 'Preview report');
      var asOf = (D.F.filter(Boolean)[0] || {}).aggTo || '';
      area.replaceChildren(h('div', { class: 'card' }, h('h3', {}, 'Report setup'), h('p', { class: 'sub' }, 'You will see every slide before anything is exported.' + (asOf ? ' Data as of ' + asOf + '.' : '')),
        h('div', { class: 'fgrid' }, h('label', { class: 'ff' }, h('span', {}, 'Scope'), scopeSel), second ? h('label', { class: 'ff' }, h('span', {}, o.scope === 'groups' ? 'School groups' : o.scope === 'sup' ? 'Supervisor' : o.scope === 'school' ? 'School group' : 'Country'), second) : null, third ? h('label', { class: 'ff' }, h('span', {}, 'Schools'), third) : null, schoolTbl ? h('div', { class: 'ff' }, h('span', {}, 'School table'), schoolTbl) : null, h('label', { class: 'ff' }, h('span', {}, 'Report for (name on the cover)'), nameIn), h('label', { class: 'ff' }, h('span', {}, 'Academic year'), ayS), h('label', { class: 'ff' }, h('span', {}, 'From month'), fromS), h('label', { class: 'ff' }, h('span', {}, 'To month'), toS)),
        h('div', { style: 'display:flex;gap:8px;margin:-4px 0 14px;flex-wrap:wrap;align-items:center' }, h('span', { class: 'sub', style: 'margin:0' }, 'Quick period:'), h('button', { class: 'btn', onclick: function () { preset('ytd'); } }, 'Year to date'), h('button', { class: 'btn', onclick: function () { preset('q'); } }, 'Current quarter'), h('button', { class: 'btn', onclick: function () { preset('3'); } }, 'Last 3 months')),
        h('div', { class: 'fgrid' }, h('div', { class: 'ff' }, h('span', {}, 'Programs'), prog), h('div', { class: 'ff' }, h('span', {}, 'Language'), langs), h('label', { class: 'ff' }, h('span', {}, 'Contact line'), contactIn)),
        h('h3', { style: 'margin:6px 0 4px' }, 'Enrollment targets (optional)'), h('p', { class: 'sub' }, 'Target = population x target %, using the Client data numbers for the schools in scope (eLearning: teachers, Accreditation: all staff, Enrichment: students). Type a manual target to override. With no target, the target slides are skipped.'), h('div', { class: 'fgrid' }, tin),
        fileBox,
        h('div', { style: 'display:flex;gap:10px;align-items:center' }, go, h('span', { class: 'sub', style: 'margin:0' }, 'The report only includes school groups you can already see in the Hub.')), err));
    }

    /* ---- v3.28: named learner file for the schools chosen in the school scope */
    function downloadLearnerFile(btn) {
      var gid = o.sgid, sids = (o.sids && o.sids.length) ? o.sids : null, nSch = sids ? sids.length : D.schoolOpts.list.length, gname = (groupMap()[gid] || ['Group ' + gid])[0];
      var m = modal(h('div', {}, h('h3', {}, 'Download learner file'), h('p', {}, 'The file lists learners by name for ' + (sids ? nSch + ' school' + (nSch > 1 ? 's' : '') + ' in ' : 'all ' + nSch + ' schools in ') + gname + ', including students. Share it only with the school or group that owns the data. This download is recorded in the audit log.'),
        h('div', { style: 'display:flex;gap:8px;justify-content:flex-end;margin-top:12px' }, h('button', { class: 'btn', onclick: function () { m.remove(); } }, 'Cancel'), h('button', { class: 'btn p', onclick: function () { go(); } }, 'Download'))));
      function go() {
        var card = m.querySelector('.card'); card.replaceChildren(h('h3', {}, 'Preparing the file...'), skeleton());
        Promise.all([api('schoolFile', { gid: gid, sids: sids || [] }), loadScript('vendor/xlsx.mini.min.js')]).then(function (r) {
          var d = r[0], wb = XLSX.utils.book_new(), head = ['School', 'Role', 'Name', 'Email', 'Course', 'Category', 'Status', 'Progress', 'Enrolled', 'Last progress', 'Certificate'], pick = [3, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], sum = [['Learner file', gname], ['Academic year', (d.platforms.eLearning[0] || d.platforms.Enrichment[0] || d.platforms.Accreditation[0] || [])[0] || o.ay], [], ['Program', 'Enrollments', 'Learners', 'Certified', 'Passed', 'In progress', 'Inactive', 'Not started']];
          ['eLearning', 'Accreditation', 'Enrichment'].forEach(function (k) {
            var rows = d.platforms[k] || [], st = {}, who = {}; rows.forEach(function (x) { st[x[11]] = (st[x[11]] || 0) + 1; who[x[7] + '|' + x[8] + '|' + x[1]] = 1; });
            sum.push([k, rows.length, Object.keys(who).length, st.Certified || 0, st.Passed || 0, st['In progress'] || 0, st.Inactive || 0, st['Not started'] || 0]);
            var ws = XLSX.utils.aoa_to_sheet([head].concat(rows.map(function (x) { return pick.map(function (i) { return x[i]; }); }))); ws['!cols'] = [34, 14, 30, 30, 40, 24, 12, 10, 12, 13, 11].map(function (w) { return { wch: w }; }); XLSX.utils.book_append_sheet(wb, ws, k);
          });
          var ws0 = XLSX.utils.aoa_to_sheet(sum); ws0['!cols'] = [{ wch: 18 }, { wch: 26 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 10 }, { wch: 12 }]; wb.SheetNames.unshift('Summary'); wb.Sheets.Summary = ws0;
          if (!d.total) throw new Error('No learner rows were found for these schools. Ask an admin to run the learner builds after deploying v3.28.');
          XLSX.writeFile(wb, 'Learners - ' + (sids && sids.length === 1 && D.schoolOpts.list.filter(function (z) { return z.sid === sids[0]; })[0] ? D.schoolOpts.list.filter(function (z) { return z.sid === sids[0]; })[0].name : gname).replace(/[\\/:*?"<>|]/g, ' ') + ' - ' + new Date().toISOString().slice(0, 10) + '.xlsx');
          m.remove(); toast(d.total + ' learner rows downloaded');
        }).catch(function (e) { m.remove(); toast(e.message, true); });
      }
    }
    /* ---- gather data for the chosen scope */
    function scopeInfo() {
      var gm = groupMap(), ids = Object.keys(gm), pick = null, name = '', certF = [{}];
      if (o.scope === 'sup') { if (!o.supv) throw new Error('Choose a supervisor.'); pick = ids.filter(function (k) { return gm[k][2] === o.supv; }); name = o.supv; certF = [{ supervisor: [o.supv] }]; }
      else if (o.scope === 'country') { if (!o.country) throw new Error('Choose a country.'); pick = ids.filter(function (k) { return gm[k][1] === o.country; }); name = o.country; certF = [{ country: [o.country] }]; }
      else if (o.scope === 'groups') { var sel = (o.f.groups || []).map(function (x) { return (x.match(/\((\d+)\)\s*$/) || [])[1]; }).filter(Boolean); if (!sel.length) throw new Error('Choose at least one school group.'); pick = sel; name = sel.length === 1 ? gm[sel[0]][0] : sel.length + ' school groups'; certF = sel.length <= 10 ? sel.map(function (g) { return { group: g }; }) : null; }
      else if (o.scope === 'school') {
        if (!o.sgid) throw new Error('Choose a school group.'); var L = (D.schoolOpts && D.schoolOpts.gid === o.sgid ? D.schoolOpts.list : []), sel = (o.sids || []).slice();
        if (!sel.length) sel = L.map(function (z) { return z.sid; }); if (!sel.length) throw new Error('This group has no school level data yet.');
        var nm = {}; L.forEach(function (z) { nm[z.sid] = z; }); name = sel.length === 1 ? (nm[sel[0]] || { name: 'School ' + sel[0] }).name : gm[o.sgid][0] + ' (' + sel.length + ' schools)';
        var gs = {}; sel.forEach(function (x) { gs[x] = 1; }); return { gids: gs, name: name, certF: null, gm: gm, school: { gid: o.sgid, sids: sel, names: nm } };
      }
      else { name = o.lang === 'ar' ? 'جميع مجموعات المدارس' : 'All school groups'; }
      var gids = null; if (pick) { gids = {}; pick.forEach(function (g) { gids[g] = 1; }); }
      return { gids: gids, name: name, certF: certF, gm: gm, schoolGids: o.scope === 'groups' && o.schoolTable && pick && pick.length <= 10 ? pick : null };
    }
    function build() {
      if (!o.programs.length) return Promise.reject(new Error('Choose at least one program.'));
      if (o.from > o.to) return Promise.reject(new Error('The From month is after the To month.'));
      var sc; try { sc = scopeInfo(); } catch (e) { return Promise.reject(e); }
      var sP = Promise.resolve(null);
      if (sc.school) sP = Promise.all(ORD.map(function (k) { return api('schoolfact', { platform: k, ay: o.ay, gids: [sc.school.gid], sids: sc.school.sids }).catch(function () { return null; }); }));
      else if (sc.schoolGids) sP = Promise.all(ORD.map(function (k) { return api('schoolfact', { platform: k, ay: o.ay, gids: sc.schoolGids }).catch(function () { return null; }); }));
      return Promise.all([loadDeckEngine(), sP]).then(function (pr) {
        var SF = pr[1], data = { platforms: {}, groupNames: sc.gm, asOf: (D.F.filter(Boolean)[0] || {}).aggTo || '', sample: !!MOCK, certs: null };
        ORD.forEach(function (k, i) { data.platforms[k] = { rows: rowsOf(D.F[i]) }; });
        data.schoolNames = null; D.schoolsAgg = null;
        function sRows(f) { return f ? f.rows.map(function (r) { return { ym: r[0], sid: String(r[1]), gid: String(r[2]), role: r[3], certified: r[4], passed: r[5], in_progress: r[6], inactive: r[7], not_started: r[8] }; }) : []; }
        if (sc.school) {
          if (!SF.some(function (f) { return f && f.rows.length; })) throw new Error('No school level data found for these schools. Deploy v3.25 and run the three build functions first.');
          var gn = {}; SF.forEach(function (f) { if (f) Object.keys(f.schools).forEach(function (x) { gn[x] = [f.schools[x][0], f.schools[x][2] || '', '']; }); }); data.groupNames = gn;
          ORD.forEach(function (k, i) { data.platforms[k] = { rows: sRows(SF[i]).map(function (r) { r.gid = r.sid; return r; }) }; });
        } else if (sc.schoolGids && SF) {
          var agg = {}, names = {}; ORD.forEach(function (k, i) { agg[k] = {}; if (!SF[i]) return; Object.keys(SF[i].schools).forEach(function (x) { names[x] = [SF[i].schools[x][0], (sc.gm[SF[i].schools[x][1]] || [''])[0]]; }); sRows(SF[i]).forEach(function (r) { if (r.ym < o.from || r.ym > o.to) return; agg[k][r.sid] = (agg[k][r.sid] || 0) + r.certified + r.passed + r.in_progress + r.inactive + r.not_started; }); });
          data.schoolNames = names; D.schoolsAgg = agg;
        }
        var certP = o.programs.indexOf('Accreditation') >= 0 && sc.certF ? Promise.all(sc.certF.map(function (f) { return api('certs', { filter: f, per: 10, page: 1 }).then(function (r) { return r.summary; }).catch(function () { return null; }); })) : Promise.resolve([]);
        return certP.then(function (list) {
          var agg = { total: 0, valid: 0, byPath: {} }, any = false; list.forEach(function (s) { if (!s || !s.byPath) return; any = true; Object.keys(s.byPath).forEach(function (p) { var b = agg.byPath[p] = agg.byPath[p] || { total: 0, valid: 0, expired: 0 }; b.total += Number(s.byPath[p].total) || 0; b.valid += Number(s.byPath[p].valid) || 0; b.expired += Number(s.byPath[p].expired) || 0; agg.total += Number(s.byPath[p].total) || 0; agg.valid += Number(s.byPath[p].valid) || 0; }); });
          data.certs = any ? agg : null; D.data = data; D.scope = sc; D.prog = {}; remodel(); if (!D.model.progs.length) throw new Error('No enrollments were found for this scope and period. Try a wider period or another scope.');
        });
      });
    }
    function remodel() {
      var sc = D.scope, ed = o.edits || {};
      var opts = { lang: o.lang, client: o.client || (o.scope === 'all' ? (o.lang === 'ar' ? 'جميع مجموعات المدارس' : 'All school groups') : sc.name), ay: o.ay, from: o.from, to: o.to, programs: ORD.filter(function (k) { return o.programs.indexOf(k) >= 0; }), unit: sc.school ? 'school' : '', schools: D.schoolsAgg || null, targets: effTargets(sc.gids), base: (function () { var b = {}; ORD.forEach(function (k) { var n = baseFor(k, sc.gids); if (n > 0) b[k] = { n: n, en: BASEDEF[k].en, ar: BASEDEF[k].ar }; }); return b; })(), gids: sc.gids, contact: o.contact };
      var m = PSReport.build(D.data, opts); // default next steps, then apply edits for the main language
      m.next.forEach(function (a, i) { var e = ed[a.k]; if (e) { var L = o.lang === 'ar' ? 'ar' : 'en'; if (e.title != null) a.title = Object.assign({}, a.title, (function (x) { x[L] = e.title; return x; })({})); if (e.text != null) a.text = Object.assign({}, a.text, (function (x) { x[L] = e.text; return x; })({})); if (e.when != null) a.when = e.when; } });
      opts.next = m.next; D.model = PSReport.build(D.data, opts); D.opts = opts;
    }

    /* ---- step 2: preview */
    function preview() {
      D.step = 'preview'; var m = D.model, lang = o.lang, off = o.off;
      function included() { var no = 0; return m.slides.map(function (s, i) { return { s: s, i: i, on: !off[s.id] }; }).filter(function (x) { return x.on; }); }
      var list = h('div', { class: 'dklist' }), stage = h('div', { class: 'dkstage' }), count = h('b', {});
      function renderList() {
        list.replaceChildren.apply(list, m.slides.map(function (s, i) { return h('label', { class: 'dkitem' + (off[s.id] ? ' off' : ''), title: 'Include this slide' }, h('input', { type: 'checkbox', checked: !off[s.id], onchange: function () { off[s.id] = !this.checked; paintStage(); renderList(); } }), h('span', { onclick: function (e) { e.preventDefault(); var el = document.getElementById('dks-' + s.id); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }, (i + 1) + '. ' + (lang === 'ar' ? s.name.ar : s.name.en))); }));
        count.textContent = included().length + ' of ' + m.slides.length;
      }
      function fit() { var w = stage.clientWidth || 900, sc = Math.min(1, w / 1280); stage.querySelectorAll('.dkwrap').forEach(function (wr) { wr.style.height = (720 * sc) + 'px'; wr.firstChild.style.transform = 'scale(' + sc + ')'; }); }
      function paintStage() {
        var no = 0; stage.replaceChildren.apply(stage, included().map(function (x) { no++; var el = PSReport.slideEl(m, lang, x.i, no); el.style.transformOrigin = 'top left'; var wr = h('div', { class: 'dkwrap', id: 'dks-' + x.s.id }, el); return wr; })); fit(); count.textContent = included().length + ' of ' + m.slides.length;
      }
      window.addEventListener('resize', fit);
      var langS = h('select', { onchange: function () { o.lang = this.value; remodel(); m = D.model; lang = o.lang; renderList(); paintStage(); } }, [['en', 'English'], ['ar', 'Arabic (RTL)'], ['both', 'Bilingual']].map(function (x) { return h('option', { value: x[0], selected: o.lang === x[0] }, x[1]); }));
      var nameIn = h('input', { type: 'text', value: o.client || (o.scope === 'all' ? (o.lang === 'ar' ? 'جميع مجموعات المدارس' : 'All school groups') : D.scope.name), oninput: function () { o.client = this.value; clearTimeout(nameIn._t); nameIn._t = setTimeout(function () { remodel(); m = D.model; paintStage(); }, 300); } });
      function track2(f) { api('track', { page: 'deck:' + f + ':' + o.scope + ':' + o.programs.join('+') + ':' + o.lang }).catch(function () { }); }
      var pp = h('button', { class: 'btn p', onclick: function () { pp.disabled = true; pp.textContent = 'Creating...'; var inc = {}; m.slides.forEach(function (s) { inc[s.id] = !off[s.id]; }); loadScript('vendor/pptxgen.bundle.js').then(function () { return PSReport.toPptx(m, lang, inc, 'Programs Report - ' + (o.client || D.scope.name).replace(/[\\/:*?"<>|]/g, '') + ' - ' + o.ay + '.pptx'); }).then(function () { toast('PowerPoint file created'); track2('pptx'); }).catch(function (e) { toast(e.message, true); }).then(function () { pp.disabled = false; pp.textContent = 'Download PowerPoint'; }); } }, 'Download PowerPoint');
      var pdf = h('button', { class: 'btn p', onclick: function () { pdf.disabled = true; pdf.textContent = 'Creating...'; downloadPdf('Programs Report - ' + (o.client || D.scope.name).replace(/[\\/:*?"<>|]/g, '') + ' - ' + o.ay + '.pdf').then(function () { toast('PDF file created'); track2('pdf'); }).catch(function (e) { toast(e.message || 'Could not create the PDF', true); }).then(function () { pdf.disabled = false; pdf.textContent = 'Download PDF'; }); } }, 'Download PDF');
      var prt = h('button', { class: 'btn', title: 'Opens the browser print window (text stays selectable)', onclick: function () { printDeck(); track2('print'); } }, 'Print version');
      /* PDF built in the page: each slide is drawn to an image with the browser's own engine and placed on a 16:9 landscape page, so the result does not depend on the browser print settings */
      /* draws a slide with the browser's own text engine (SVG foreignObject), so Arabic shaping matches the preview */
      function slideToJpeg(el) {
        var W = 1280, H = 720, SC = 2;
        function inline(src, dst) { var cs = getComputedStyle(src), t = ''; for (var i = 0; i < cs.length; i++) t += cs[i] + ':' + cs.getPropertyValue(cs[i]) + ';'; dst.setAttribute('style', t); for (var k = 0; k < src.children.length; k++) inline(src.children[k], dst.children[k]); }
        var c = el.cloneNode(true); inline(el, c); c.style.position = 'static'; c.style.margin = '0'; c.style.transform = 'none';
        var xml = new XMLSerializer().serializeToString(c);
        var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '"><foreignObject x="0" y="0" width="' + W + '" height="' + H + '">' + xml.replace(/^<([a-z0-9]+)/i, '<$1 xmlns="http://www.w3.org/1999/xhtml"') + '</foreignObject></svg>';
        return new Promise(function (ok, no) {
          var im = new Image(); im.onload = function () { var cv = document.createElement('canvas'); cv.width = W * SC; cv.height = H * SC; var g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height); var d = atob(cv.toDataURL('image/jpeg', 0.92).split(',')[1]), u = new Uint8Array(d.length); for (var i = 0; i < d.length; i++) u[i] = d.charCodeAt(i); ok({ b: u, w: cv.width, h: cv.height }); };
          im.onerror = function () { no(new Error('Could not draw a slide')); }; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
        });
      }
      function downloadPdf(name) {
        var host = h('div', { style: 'position:fixed;left:-20000px;top:0;width:13.333in;pointer-events:none' }); document.body.appendChild(host);
        var no = 0, pages = [];
        return Promise.resolve(document.fonts && document.fonts.ready).then(function () {
          var seq = Promise.resolve();
          included().forEach(function (x) { no++; var n = no; seq = seq.then(function () { var el = PSReport.slideEl(m, lang, x.i, n); host.replaceChildren(el); return slideToJpeg(el).then(function (pg) { pages.push(pg); }); }); });
          return seq;
        }).then(function () {
          if (!pages.length) throw new Error('No slides selected');
          var parts = [], offs = [], len = 0, enc = new TextEncoder();
          function add(v) { var u = typeof v === 'string' ? enc.encode(v) : v; parts.push(u); len += u.length; }
          function obj(id, body) { offs[id] = len; add(id + ' 0 obj\n' + body + '\nendobj\n'); }
          add('%PDF-1.4\n'); var kids = pages.map(function (_, i) { return (5 + 3 * i) + ' 0 R'; }).join(' ');
          obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, '<< /Type /Pages /Kids [' + kids + '] /Count ' + pages.length + ' >>');
          pages.forEach(function (pg, i) {
            var im = 3 + 3 * i, ct = 4 + 3 * i, pa = 5 + 3 * i, cs = 'q 960 0 0 540 0 0 cm /Im0 Do Q';
            offs[im] = len; add(im + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + pg.w + ' /Height ' + pg.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + pg.b.length + ' >>\nstream\n'); add(pg.b); add('\nendstream\nendobj\n');
            obj(ct, '<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream');
            obj(pa, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 960 540] /Resources << /XObject << /Im0 ' + im + ' 0 R >> >> /Contents ' + ct + ' 0 R >>');
          });
          var n = 3 + 3 * pages.length, xr = len; add('xref\n0 ' + n + '\n0000000000 65535 f \n'); for (var k = 1; k < n; k++) add(('0000000000' + offs[k]).slice(-10) + ' 00000 n \n');
          add('trailer\n<< /Size ' + n + ' /Root 1 0 R >>\nstartxref\n' + xr + '\n%%EOF');
          var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(parts, { type: 'application/pdf' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
        }).then(function () { host.remove(); }, function (e) { host.remove(); throw e; });
      }
      function printDeck() {
        var host = h('div', { id: 'dk-print' }), no = 0; included().forEach(function (x) { no++; host.appendChild(h('div', { class: 'dk-page' }, PSReport.slideEl(m, lang, x.i, no))); });
        var st = h('style', { id: 'dk-print-style' }, '@page{size:13.333in 7.5in;margin:0}'); document.head.appendChild(st); document.body.appendChild(host); document.body.classList.add('dk-printing');
        function done() { document.body.classList.remove('dk-printing'); host.remove(); st.remove(); window.removeEventListener('afterprint', done); } window.addEventListener('afterprint', done);
        setTimeout(function () { window.print(); }, 100); toast('In the print window choose "Save as PDF" as the destination');
      }
      var nx = h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', {}, 'Next steps slide'), h('p', { class: 'sub' }, 'Suggested from the numbers. Edit the wording for the language you are previewing.'), m.next.slice(0, 3).map(function (a) {
        var L = lang === 'ar' ? 'ar' : 'en', ed = o.edits[a.k] = o.edits[a.k] || {};
        function field(lbl, key, val) { return h('label', { class: 'ff' }, h('span', {}, a.k + ': ' + lbl), h('input', { type: 'text', value: val || '', oninput: function () { ed[key] = this.value; clearTimeout(this._t); this._t = setTimeout(function () { remodel(); m = D.model; paintStage(); }, 400); } })); }
        return h('div', { class: 'fgrid' }, field('action', 'title', a.title[L]), field('details', 'text', a.text[L]), field('when (optional)', 'when', a.when));
      }));
      var skip = m.skipped.length ? h('p', { class: 'sub', style: 'color:var(--warn)' }, 'No enrollments in this scope and period for: ' + m.skipped.join(', ') + '. Those sections are left out.') : null;
      area.replaceChildren(h('div', { class: 'card', style: 'margin-bottom:14px' }, h('div', { style: 'display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end' }, h('button', { class: 'btn', onclick: function () { window.removeEventListener('resize', fit); D.step = 'setup'; setup(); } }, 'Back to setup'), h('label', { class: 'ff' }, h('span', {}, 'Report for'), nameIn), h('label', { class: 'ff' }, h('span', {}, 'Language'), langS), h('span', { style: 'flex:1' }), h('span', { class: 'sub', style: 'margin:0' }, 'Slides included: ', count), pp, pdf, prt), skip, h('p', { class: 'sub', style: 'margin:8px 0 0' }, 'Untick a slide on the left to leave it out. What you see here is what both files contain. The PDF is created here as landscape 16:9 pages. "Print version" opens the browser print window instead (choose "Save as PDF", landscape, margins none).')),
        h('div', { class: 'dkgrid' }, list, h('div', {}, stage, nx)));
      renderList(); paintStage(); setTimeout(fit, 0);
    }
  };

  PAGES.users = function (box) {
    var orgFile = h('input', { type: 'file', accept: '.xlsx,.xls,.csv', style: 'display:none', onchange: function () { var f = orgFile.files[0]; orgFile.value = ''; if (f) orgImport(f, function () { S.cache.users = null; render(); }); } });
    if (lvl() < 80) { box.appendChild(h('div', { class: 'empty' }, 'Not allowed for your role')); return; }
    box.appendChild(head(t('users'), 'Roles: Super Admin, Admin, Manager, PS Supervisor', [h('button', { class: 'btn p', onclick: function () { userForm(); } }, '+ Add user'), h('button', { class: 'btn', title: 'Fill in titles, direct managers and regions in Excel, then upload', onclick: function () { var d = S.cache.users, tm = S.cache.team; if (!d) return; orgDownload(d, (tm && tm.regions) || ORG_REGIONS); } }, 'Download hierarchy'), h('button', { class: 'btn', onclick: function () { orgFile.click(); } }, 'Import hierarchy'), orgFile, h('button', { class: 'btn', onclick: function () { api('runPipeline').then(function (r) { toast('Data refreshed: ' + r.certificates + ' certificates'); S.cache = {}; S.memo = {}; }).catch(function (e) { toast(e.message, true); }); } }, 'Refresh data')]));
    var ph = skeleton(); box.appendChild(ph);
    Promise.all([load('users', 'users', null, true), load('team', 'team', null, true)]).then(function (both) {
      ph.remove();
      var rows = both[0], regions = both[1].regions || ORG_REGIONS, byName = {}; rows.forEach(function (r) { byName[orgKey(r.name)] = r; });
      var active = rows.filter(function (r) { return String(r.active).toUpperCase() !== 'FALSE'; }), names = active.map(function (r) { return r.name; }).sort(function (a, b) { return a.localeCompare(b); });
      function saveField(r, patch, els) {
        els.forEach(function (e) { e.disabled = true; });
        return api('saveUser', { record: Object.assign({ id: r.id }, patch) }).then(function () { Object.keys(patch).forEach(function (k) { r[k] = patch[k]; }); S.cache.team = null; toast('Saved'); }).catch(function (e) { toast(e.message, true); throw e; }).then(function () { els.forEach(function (x) { x.disabled = false; }); }, function () { els.forEach(function (x) { x.disabled = false; }); });
      }
      function mgrSel(r) {
        var cur = r.manager || '', opts = names.filter(function (n) { return orgKey(n) !== orgKey(r.name); });
        if (cur && opts.indexOf(cur) < 0) opts.unshift(cur);
        var sel = h('select', { class: 'cin', 'aria-label': 'Direct manager of ' + r.name, onclick: function (e) { e.stopPropagation(); }, onchange: function () {
          var v = sel.value, patch = { manager: v }, m = v && byName[orgKey(v)], els = [sel];
          if (m && !r.region && m.region) { patch.region = m.region; if (r._reg) { r._reg.value = m.region; els.push(r._reg); } }
          saveField(r, patch, els).then(function () { cur = r.manager || ''; }, function () { sel.value = cur; if (r._reg) r._reg.value = r.region || ''; });
        } }, h('option', { value: '' }, '(none)'), opts.map(function (n) { return h('option', { value: n, selected: n === cur }, n); }));
        return sel;
      }
      function regSel(r) {
        var cur = r.region || '', opts = regions.slice(); if (cur && opts.indexOf(cur) < 0) opts.push(cur);
        var sel = h('select', { class: 'cin', 'aria-label': 'Region of ' + r.name, onclick: function (e) { e.stopPropagation(); }, onchange: function () {
          saveField(r, { region: sel.value }, [sel]).then(function () { cur = r.region || ''; }, function () { sel.value = cur; });
        } }, h('option', { value: '' }, '(none)'), opts.map(function (n) { return h('option', { value: n, selected: n === cur }, n); }));
        r._reg = sel; return sel;
      }
      box.appendChild(h('div', { class: 'card' }, h('p', { class: 'sub', style: 'margin:0 0 8px' }, 'Pick the direct manager and region right in the table. It saves at once and the Team hierarchy page follows. Click a row to edit the job title and other details.'), table([{ h: 'Username', k: 'username' }, { h: 'Name', k: 'name' }, { h: 'Title', k: 'title' }, { h: 'Role', k: 'role' }, { h: 'Direct manager', f: mgrSel }, { h: 'Region', f: regSel }, { h: 'Email', k: 'email' }, { h: 'Active', f: function (r) { return h('span', { class: 'tag ' + (String(r.active).toUpperCase() === 'FALSE' ? 'bad' : 'ok') }, String(r.active).toUpperCase() === 'FALSE' ? 'No' : 'Yes'); } }, { h: '', f: function (r) { return h('button', { class: 'btn', onclick: function (e) { e.stopPropagation(); if (!confirm('Reset password for ' + r.username + '?')) return; api('resetPassword', { id: r.id }).then(function (d) { showTemp(r.username, d.temporaryPassword); }).catch(function (x) { toast(x.message, true); }); } }, 'Reset'); } }], rows, userForm)));
    }).catch(fail(box, ph));
  };
  // ---------- v3.30: Team hierarchy (everyone from Supervisor up can look; admins set the links on the Users page)
  PAGES.team = function (box) {
    var st = S.tm = S.tm || { region: '', q: '' };
    box.appendChild(head(t('team'), 'Who reports to whom. The direct manager, region and title are set on the Users page' + (lvl() >= 80 ? ' (you can edit them there).' : ' by an admin.'), lvl() >= 80 ? [h('a', { class: 'btn', href: '#/users' }, 'Edit on the Users page')] : []));
    var ph = skeleton(); box.appendChild(ph);
    load('team', 'team', null, true).then(function (d) {
      ph.remove();
      var by = {}, kids = {}, seen = {}, people = d.people.slice(), order = d.regions || ORG_REGIONS, LV = { 'Super Admin': 5, Admin: 4, Executive: 4, Manager: 3, 'PS Supervisor': 1 };
      people.forEach(function (p) { by[orgKey(p.name)] = p; });
      function parentOf(p) { var m = p.manager && by[orgKey(p.manager)]; return m && m !== p ? m : null; }
      people.forEach(function (p) { var m = parentOf(p); if (m) (kids[orgKey(m.name)] = kids[orgKey(m.name)] || []).push(p); });
      function ri(p) { var i = order.indexOf(p.region); return i < 0 ? 99 : i; }
      Object.keys(kids).forEach(function (k) { kids[k].sort(function (a, b) { return ri(a) - ri(b) || (LV[b.role] || 0) - (LV[a.role] || 0) || a.name.localeCompare(b.name); }); });
      var roots = people.filter(function (p) { return !parentOf(p); }), trees = roots.filter(function (p) { return (kids[orgKey(p.name)] || []).length; }).sort(function (a, b) { return (LV[b.role] || 0) - (LV[a.role] || 0) || a.name.localeCompare(b.name); }), loose = roots.filter(function (p) { return !(kids[orgKey(p.name)] || []).length; }).sort(function (a, b) { return a.name.localeCompare(b.name); });
      var cards = [];
      function initials(n) { var w = String(n).trim().split(/\s+/); return ((w[0] || '')[0] || '') + ((w.length > 1 ? w[w.length - 1][0] : '') || ''); }
      function tone(p) { return p.role === 'Manager' ? 'mid' : (p.role === 'PS Supervisor' ? 'low' : 'top'); }
      function card(p, eff, label, unlinked) {
        var el = h('div', { class: 'tcard ' + tone(p) + (unlinked ? ' unl' : ''), title: p.name + ' (' + p.username + ')' + (p.region ? ', ' + p.region : '') }, h('span', { class: 'tav' }, initials(p.name).toUpperCase()), h('span', { class: 'tnm' }, h('b', {}, p.name), h('small', {}, p.title || p.role)));
        el._p = p; el._eff = eff; cards.push(el); return label ? h('div', { class: 'tcw' }, h('div', { class: 'treg' }, label), el) : el;
      }
      function node(p, parentEff, guard) {
        var k = orgKey(p.name); if (guard[k]) return h('div', {}); guard = Object.assign({}, guard); guard[k] = 1;
        var eff = p.region || parentEff || '', label = p.region && p.region !== parentEff ? p.region : '', kidsL = kids[k] || [], leafOnly = kidsL.length && kidsL.every(function (c) { return !(kids[orgKey(c.name)] || []).length; });
        var n = h('div', { class: 'tn' }, card(p, eff, label));
        if (kidsL.length) n.appendChild(h('div', { class: 'tkids ' + (leafOnly ? 'v' : 'h') }, kidsL.map(function (c) { return node(c, eff, guard); })));
        return n;
      }
      var tree = h('div', { class: 'otree' }, trees.map(function (r) { return node(r, '', {}); }));
      var unl = loose.length ? h('div', { class: 'tloose' }, h('h3', {}, 'Unlinked (no manager)'), h('p', { class: 'sub' }, 'People without a direct manager who do not manage anyone. Set a direct manager on the Users page to place them in the chart.'), h('div', { class: 'tlrow' }, loose.map(function (p) { return card(p, p.region || '', '', true); }))) : null;
      function paint() {
        var q = st.q.trim().toLowerCase(), n = 0;
        cards.forEach(function (c) { var p = c._p, hit = (!st.region || c._eff === st.region) && (!q || [p.name, p.username, p.title, p.region].join(' ').toLowerCase().indexOf(q) >= 0); c.classList.toggle('dim', !hit && !!(st.region || q)); c.classList.toggle('hit', hit && !!q); if (hit) n++; });
        cnt.textContent = (st.region || q) ? n + ' match' + (n === 1 ? '' : 'es') : people.length + ' people';
      }
      var cnt = h('span', { class: 'sub', style: 'margin:0' });
      var rsel = h('select', { class: 'viewas', 'aria-label': 'Region', onchange: function () { st.region = rsel.value; paint(); } }, h('option', { value: '' }, 'All regions'), order.map(function (r) { return h('option', { value: r, selected: st.region === r }, r); }));
      var q = h('input', { type: 'search', placeholder: 'Search name or title', value: st.q, 'aria-label': 'Search the hierarchy', oninput: function () { st.q = q.value; paint(); } });
      var legend = h('div', { class: 'tleg' }, [['top', 'Leadership and admins'], ['mid', 'Managers'], ['low', 'Supervisors']].map(function (x) { return h('span', {}, h('i', { class: 'tsw ' + x[0] }), x[1]); }), h('span', {}, h('i', { class: 'tsw unl' }), 'Unlinked (no manager)'));
      box.appendChild(h('div', { class: 'filters', style: 'align-items:center' }, q, rsel, cnt)); box.appendChild(h('div', { class: 'card' }, legend, trees.length ? tree : h('div', { class: 'empty' }, people.length ? 'No manager links yet. An admin can set the direct manager for each user on the Users page, or import them from Excel.' : 'No users yet.')));
      if (unl) box.appendChild(h('div', { class: 'card', style: 'margin-top:14px' }, unl));
      paint();
    }).catch(fail(box, ph));
  };
  // ---------- v3.30: hierarchy import / download for the Users page
  var ORG_REGIONS = ['Coordinator', 'Central Region', 'Eastern Region', 'Western Region', 'Egypt Region', 'Training Unit'];
  function orgKey(n) { return String(n || '').toLowerCase().replace(/[\s._\-]+/g, ''); }
  function orgDownload(rows, regions) {
    return loadScript('vendor/xlsx.mini.min.js').then(function () {
      var data = rows.filter(function (r) { return String(r.active).toUpperCase() !== 'FALSE'; }).map(function (r) { return { Username: r.username, Name: r.name, Role: r.role, Title: r.title || '', 'Direct manager': r.manager || '', Region: r.region || '' }; });
      var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Hierarchy');
      var help = [['How to use'], ['Fill Title, Direct manager (a full name or username from this sheet) and Region, keep the Username column, then upload the file on the Users page.'], ['An empty Direct manager or Region cell clears it. Delete a whole column to leave that field untouched.'], ['Nothing is saved until you review the list of changes and confirm.'], [''], ['Allowed regions']].concat(regions.map(function (x) { return [x]; }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(help), 'Read me'); XLSX.writeFile(wb, 'hub-team-hierarchy-' + new Date().toISOString().slice(0, 10) + '.xlsx');
    });
  }
  function orgImport(file, done) {
    loadScript('vendor/xlsx.mini.min.js').then(function () { return file.arrayBuffer(); }).then(function (buf) {
      var wb = XLSX.read(buf, { type: 'array' }), ws = wb.Sheets[wb.SheetNames[0]], raw = XLSX.utils.sheet_to_json(ws, { defval: '' }), out = [], has = {};
      raw.forEach(function (x) {
        var k = {}; Object.keys(x).forEach(function (c) { k[String(c).toLowerCase().replace(/[^a-z]/g, '')] = x[c]; });
        var o = {}; if (k.username !== undefined) o.username = String(k.username).trim(); if (k.name !== undefined) o.name = String(k.name).trim();
        if (!o.username && !o.name) return;
        var mg = k.directmanager !== undefined ? k.directmanager : k.manager; if (mg !== undefined) { o.manager = String(mg).trim(); has.manager = 1; }
        if (k.region !== undefined) { o.region = String(k.region).trim(); has.region = 1; } if (k.title !== undefined) { o.title = String(k.title).trim(); has.title = 1; }
        out.push(o);
      });
      if (!out.length) throw new Error('No rows with a Username or Name were found. Download the hierarchy sheet and keep its column names.');
      if (!has.manager && !has.region && !has.title) throw new Error('The file has none of the columns Title, Direct manager or Region.');
      return api('saveOrg', { rows: out, dryRun: true }).then(function (res) { review(res, out, done); });
    }).catch(function (e) { toast(e.message, true); });
  }
  function review(res, rows, done) {
    var ch = res.changes, rej = res.rejected, m = modal(h('div', {}));
    var list = h('div', { class: 'tw', style: 'max-height:42vh' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Person'), h('th', {}, 'Field'), h('th', {}, 'Now'), h('th', {}, 'New'))), h('tbody', {}, ch.length ? [].concat.apply([], ch.map(function (c) { return c.diff.map(function (d, i) { return h('tr', {}, h('td', {}, i ? '' : c.name), h('td', {}, d.f), h('td', {}, d.from || '-'), h('td', {}, d.to || '(cleared)')); }); })) : [h('tr', {}, h('td', { colspan: 4 }, 'Nothing would change.'))])));
    var go = h('button', { class: 'btn p', disabled: !ch.length, onclick: function () {
      go.disabled = true; go.textContent = 'Saving...';
      api('saveOrg', { rows: rows }).then(function (r2) { m.remove(); toast(r2.saved + ' user' + (r2.saved === 1 ? '' : 's') + ' updated'); S.cache.users = null; S.cache.team = null; done(); }).catch(function (e) { toast(e.message, true); go.disabled = false; go.textContent = 'Confirm and save'; });
    } }, 'Confirm and save');
    m.querySelector('.card').replaceChildren(h('button', { class: 'mx', type: 'button', 'aria-label': 'Close', onclick: function () { m.remove(); } }, '×'), h('div', {}, h('h3', {}, 'Review changes'),
      h('p', { class: 'sub' }, ch.length + ' user' + (ch.length === 1 ? '' : 's') + ' will change, ' + res.unchanged + ' unchanged' + (rej.length ? ', ' + rej.length + ' skipped.' : '.')), list,
      rej.length ? h('div', { style: 'margin-top:10px' }, h('b', {}, 'Skipped rows'), h('ul', { class: 'sub', style: 'max-height:120px;overflow:auto;margin:4px 0 0 16px' }, rej.slice(0, 30).map(function (x) { return h('li', {}, x.who + ': ' + x.reason); }))) : null,
      h('div', { style: 'display:flex;gap:8px;justify-content:flex-end;margin-top:12px' }, h('button', { class: 'btn', onclick: function () { m.remove(); } }, 'Cancel'), go)));
  }
  // ---------- usage report (Super Admin only)
  PAGES.usage = function (box) {
    if (!(S.real && S.real.role === 'Super Admin')) { box.appendChild(h('div', { class: 'empty' }, 'Not allowed for your role')); return; }
    var days = S.usageDays || 30;
    function when(iso) { if (!iso) return '-'; var d = new Date(iso); return isNaN(d) ? '-' : d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' }); }
    function bars(list, key, label, color) {
      var W = 640, H = 120, pad = 22, n = list.length, mx = Math.max(1, Math.max.apply(null, list.map(function (x) { return x[key]; }))), bw = (W - pad) / n, out = '';
      list.forEach(function (x, i) { var bh = Math.round((H - 26) * x[key] / mx); out += '<rect x="' + (pad + i * bw + 1) + '" y="' + (H - 18 - bh) + '" width="' + Math.max(1, bw - 2) + '" height="' + Math.max(bh, x[key] ? 1 : 0) + '" rx="2" fill="' + color + '"><title>' + x.d + ': ' + x[key] + ' ' + label + '</title></rect>'; });
      out += '<text x="' + pad + '" y="' + (H - 4) + '" font-size="10" fill="var(--muted)">' + list[0].d.slice(5) + '</text><text x="' + (W - 2) + '" y="' + (H - 4) + '" font-size="10" text-anchor="end" fill="var(--muted)">' + list[n - 1].d.slice(5) + '</text><text x="0" y="10" font-size="10" fill="var(--muted)">' + mx + '</text>';
      var sp = document.createElement('div'); sp.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + label + ' per day" style="width:100%;height:auto;display:block">' + out + '</svg>'; return sp;
    }
    function csv(rows, cols, name) {
      var q = function (v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      var txt = '﻿' + cols.map(function (c) { return q(c.h); }).join(',') + '\n' + rows.map(function (r) { return cols.map(function (c) { return q(c.f ? c.f(r) : r[c.k]); }).join(','); }).join('\n');
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    }
    var sel = h('select', { class: 'viewas', 'aria-label': 'Period', onchange: function () { S.usageDays = Number(sel.value); S.cache.usage = null; render(true); } }, [7, 30, 90].map(function (d) { return h('option', { value: d, selected: d === days }, 'Last ' + d + ' days'); }));
    box.appendChild(head(t('usage'), 'Who signs in and which pages they open. Visible to the Super Admin only.', [sel, h('button', { class: 'btn', onclick: function () { S.cache.usage = null; render(true); } }, t('refresh'))]));
    var ph = skeleton(); box.appendChild(ph);
    load('usage', 'usage', { days: days }, true).then(function (d) {
      ph.remove(); var T = d.tiles;
      box.appendChild(h('div', { class: 'grid g4 strip' }, kpi('Active users, 7 days', num(T.active7), 'of ' + num(T.users) + ' active accounts'), kpi('Active users, 30 days', num(T.active30), pct(T.users ? T.active30 / T.users : 0) + ' of accounts'), kpi('Logins, last ' + d.days + ' days', num(T.logins), num(T.failed) + ' failed attempts'), kpi('Page views, last ' + d.days + ' days', num(T.views), 'page names only'), kpi('Never signed in', num(T.never), 'accounts with no login on record')));
      box.appendChild(h('div', { class: 'grid g2' }, h('div', { class: 'card' }, h('h3', {}, 'Logins per day'), bars(d.daily, 'logins', 'logins', 'var(--accent, #1f8a9e)')), h('div', { class: 'card' }, h('h3', {}, 'Page views per day'), bars(d.daily, 'views', 'page views', 'var(--active, #3b82f6)'))));
      var mxv = Math.max(1, d.pages.length ? d.pages[0].views : 1);
      box.appendChild(h('div', { class: 'card', style: 'margin-bottom:14px' }, h('h3', {}, 'Most visited pages'), h('p', { class: 'sub' }, d.note),
        table([{ h: 'Page', k: 'page' }, { h: 'Views', f: function (r) { return num(r.views); } }, { h: 'People', f: function (r) { return num(r.users); } }, { h: 'Share', f: function (r) { return h('div', { style: 'height:8px;border-radius:99px;background:var(--line);min-width:120px' }, h('div', { style: 'height:100%;border-radius:99px;background:var(--accent, #1f8a9e);width:' + Math.round(100 * r.views / mxv) + '%' })); } }], d.pages)));
      var pcols = [{ h: 'Name', k: 'name' }, { h: 'Username', k: 'username' }, { h: 'Role', k: 'role' }, { h: 'Last seen', f: function (r) { return when(r.lastSeen); } }, { h: 'Logins', f: function (r) { return num(r.logins); } }, { h: 'Page views', f: function (r) { return num(r.views); } }, { h: 'Top page', f: function (r) { return r.topPage || '-'; } }, { h: 'Failed', f: function (r) { return num(r.failed); } },
        { h: 'Status', f: function (r) { var idle = r.lastSeen && (Date.now() - new Date(r.lastSeen).getTime()) > 30 * 86400000; return h('span', { class: 'tag ' + (r.neverLoggedIn ? 'bad' : idle ? 'warn' : 'ok') }, r.neverLoggedIn ? 'Never signed in' : idle ? 'Idle 30+ days' : 'Active'); } }];
      box.appendChild(h('div', { class: 'card', style: 'margin-bottom:14px' }, h('div', { style: 'display:flex;justify-content:space-between;align-items:center;gap:8px' }, h('h3', {}, 'People'), h('button', { class: 'btn', onclick: function () { csv(d.people, pcols.slice(0, 8), 'ps-hub-usage-people.csv'); } }, t('export'))), table(pcols, d.people)));
      box.appendChild(h('div', { class: 'card' }, h('h3', {}, 'Security and changes'), h('p', { class: 'sub' }, 'Failed logins, password changes, user changes and exports (latest 100 in the period).'),
        table([{ h: 'When', f: function (r) { return when(r.time); } }, { h: 'User', k: 'user' }, { h: 'Event', k: 'action' }, { h: 'Detail', k: 'detail' }], d.security)));
    }).catch(fail(box, ph));
  };
  function showTemp(user, pw) { var m = modal(h('div', {}, h('h3', {}, 'Temporary password for ' + user), h('p', { class: 'sub' }, 'Shown once. The user must change it at first login.'), h('div', { class: 'card', style: 'font-family:monospace;font-size:18px;text-align:center' }, pw), h('div', { style: 'margin-top:12px;display:flex;gap:8px;justify-content:flex-end' }, h('button', { class: 'btn', onclick: function () { navigator.clipboard && navigator.clipboard.writeText(pw); toast('Copied'); } }, 'Copy'), h('button', { class: 'btn p', onclick: function () { m.remove(); } }, 'Done')))); }
  function orgNames(rec) { return (S.cache.users || []).filter(function (r) { return String(r.active).toUpperCase() !== 'FALSE' && r.id !== rec.id; }).map(function (r) { return r.name; }).sort(function (a, b) { return a.localeCompare(b); }); }
  function userForm(rec) {
    rec = rec || {}; var f = {}; function inp(k, label, opts) { var el = opts ? h('select', {}, opts.map(function (o) { return h('option', { value: o, selected: rec[k] === o }, o); })) : h('input', { value: rec[k] || '' }); f[k] = el; return [h('label', {}, label), el]; }
    var roles = ['PS Supervisor', 'Manager', 'Admin'].concat(S.user.role === 'Super Admin' ? ['Super Admin'] : []), err = h('div', { class: 'err', style: 'color:var(--bad)' });
    var m = modal(h('div', { class: 'f' }, h('h3', {}, rec.id ? 'Edit ' + rec.username : 'Add user'), inp('username', 'Username'), inp('name', 'Full name (supervisors: exactly as in CRM "Assigned To")'), inp('title', 'Job title (shown on the Team hierarchy)'), inp('role', 'Role', roles), inp('manager', 'Direct manager', [''].concat(orgNames(rec))), inp('region', 'Region', [''].concat((S.cache.team && S.cache.team.regions) || ORG_REGIONS)), inp('email', 'Email'), inp('active', 'Active', ['TRUE', 'FALSE']), err,
      h('div', { style: 'margin-top:14px;display:flex;gap:8px;justify-content:flex-end' }, h('button', { class: 'btn', onclick: function () { m.remove(); } }, 'Cancel'), h('button', { class: 'btn p', onclick: function () {
        var out = { id: rec.id }; Object.keys(f).forEach(function (k) { out[k] = f[k].value; }); if (!out.username || !out.name) { err.textContent = 'Username and name are required'; return; }
        api('saveUser', { record: out }).then(function (d) { m.remove(); S.cache.users = null; if (d.temporaryPassword) showTemp(out.username, d.temporaryPassword); else toast('Saved'); render(); }).catch(function (e) { err.textContent = e.message; });
      } }, 'Save'))));
  }

  // ---------- v3.9: Training Requests dashboard (Manager, Executive, Admin, Super Admin; not supervisors)
  var RD_STATUS = [['Requested', 'var(--muted, #8a97a8)'], ['Under review', '#3b82f6'], ['Approved', '#1f8a9e'], ['Scheduled', '#6366f1'], ['Delivered', '#d99a1c'], ['Closed', '#2f9e63'], ['Completed', '#1f7a4d'], ['Rejected', 'var(--bad, #d64545)']];
  function rdPeriods() {
    var d = new Date(), ay = new Date(d.getFullYear() - (d.getMonth() >= 8 ? 0 : 1), 8, 1);
    return [['all', 'All time', ''], ['ay', 'This academic year', ay.toISOString().slice(0, 10)], ['90', 'Last 90 days', new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10)], ['30', 'Last 30 days', new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10)]];
  }
  function rdHBars(items, color) {
    var mx = Math.max.apply(null, items.map(function (x) { return x.n; }).concat([1]));
    return items.length ? h('div', { style: 'display:flex;flex-direction:column;gap:6px' }, items.map(function (x) {
      return h('div', { style: 'display:grid;grid-template-columns:minmax(90px,38%) 1fr 34px;align-items:center;gap:8px;font-size:13px', title: x.label + ': ' + x.n }, h('span', { style: 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap' }, x.label),
        h('div', { style: 'background:var(--line);border-radius:6px;height:10px;overflow:hidden' }, h('i', { style: 'display:block;height:100%;width:' + (x.n / mx * 100) + '%;background:' + (x.color || color || 'var(--accent, #1f8a9e)') })), h('b', { style: 'text-align:right' }, String(x.n)));
    })) : h('p', { class: 'sub' }, 'No data for this selection.');
  }
  function rdCount(rows, key, top) {
    var m = {}; rows.forEach(function (r) { var k = String(r[key] || '').trim() || '(not set)'; m[k] = (m[k] || 0) + 1; });
    var out = Object.keys(m).map(function (k) { return { label: k, n: m[k] }; }).sort(function (a, b) { return b.n - a.n || a.label.localeCompare(b.label); });
    return top ? out.slice(0, top) : out;
  }
  function rdMonths(rows) {
    var m = {}; rows.forEach(function (r) { var k = String(r.createdAt || '').slice(0, 7); if (/^\d{4}-\d{2}$/.test(k)) m[k] = (m[k] || 0) + 1; });
    var keys = Object.keys(m).sort(); if (!keys.length) return [];
    var out = [], y = Number(keys[0].slice(0, 4)), mo = Number(keys[0].slice(5)), end = keys[keys.length - 1];
    for (var i = 0; i < 60; i++) { var k = y + '-' + ('0' + mo).slice(-2); out.push({ label: k, n: m[k] || 0 }); if (k >= end) break; mo++; if (mo > 12) { mo = 1; y++; } }
    return out;
  }
  function rdMonthChart(list) {
    if (!list.length) return h('p', { class: 'sub' }, 'No data for this selection.');
    var W = 640, H = 150, pad = 26, n = list.length, mx = Math.max.apply(null, list.map(function (x) { return x.n; }).concat([1])), bw = (W - pad) / n, out = '';
    list.forEach(function (x, i) { var bh = Math.round((H - 34) * x.n / mx), bx = pad + i * bw; out += '<rect x="' + (bx + 3) + '" y="' + (H - 20 - bh) + '" width="' + Math.max(2, bw - 6) + '" height="' + Math.max(bh, x.n ? 1 : 0) + '" rx="3" fill="var(--accent, #1f8a9e)"><title>' + x.label + ': ' + x.n + '</title></rect>'; if (x.n) out += '<text x="' + (bx + bw / 2) + '" y="' + (H - 24 - bh) + '" font-size="10" text-anchor="middle" fill="var(--text)">' + x.n + '</text>'; if (n <= 14 || i % Math.ceil(n / 12) === 0) out += '<text x="' + (bx + bw / 2) + '" y="' + (H - 5) + '" font-size="10" text-anchor="middle" fill="var(--muted)">' + x.label.slice(2) + '</text>'; });
    var sp = document.createElement('div'); sp.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Requests per month" style="width:100%;height:auto;display:block">' + out + '</svg>'; return sp;
  }
  function rdCsv(rows) {
    var cols = ['id', 'createdAt', 'client', 'country', 'platform', 'audience', 'attendees', 'mode', 'language', 'preferredStart', 'hours', 'supervisor', 'status', 'trainer', 'noticeOk', 'actualAttendees', 'surveyDone'];
    var q = function (v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var txt = '﻿' + cols.join(',') + '\n' + rows.map(function (r) { return cols.map(function (c) { return q(r[c]); }).join(','); }).join('\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = 'training-requests.csv'; document.body.appendChild(a); a.click(); a.remove();
  }
  PAGES.reqdash = function (box) {
    if (lvl() < 60) { box.appendChild(h('div', { class: 'empty' }, 'Not allowed for your role')); return; }
    var st = S.rd = S.rd || { period: 'all', country: '', sup: '' }, periods = rdPeriods();
    var body = h('div', {}), ph = skeleton();
    var pSel = h('select', { class: 'viewas', 'aria-label': 'Period', onchange: function () { st.period = pSel.value; draw(); } }, periods.map(function (p) { return h('option', { value: p[0], selected: p[0] === st.period }, p[1]); }));
    var cSel = h('select', { class: 'viewas', 'aria-label': 'Country', onchange: function () { st.country = cSel.value; draw(); } }), sSel = h('select', { class: 'viewas', 'aria-label': 'Supervisor', onchange: function () { st.sup = sSel.value; draw(); } });
    var all = [], shown = [];
    box.appendChild(head(t('reqdash'), 'How training requests are moving: volume, decisions, delivery, attendance and survey follow up. For managers and above.', [pSel, cSel, sSel, h('button', { class: 'btn', onclick: function () { rdCsv(shown); } }, t('export')), h('button', { class: 'btn', onclick: function () { window.print(); } }, t('print')), h('button', { class: 'btn', onclick: function () { S.cache.requests = null; render(true); } }, t('refresh'))]));
    box.appendChild(ph); box.appendChild(body);
    function fill(sel, label, vals, cur) { sel.replaceChildren.apply(sel, [h('option', { value: '' }, label)].concat(vals.map(function (v) { return h('option', { value: v, selected: v === cur }, v); }))); }
    function draw() {
      var from = (periods.filter(function (p) { return p[0] === st.period; })[0] || periods[0])[2];
      shown = all.filter(function (r) { return (!from || String(r.createdAt || '') >= from) && (!st.country || r.country === st.country) && (!st.sup || r.supervisor === st.sup); });
      var n = shown.length, by = {}; shown.forEach(function (r) { by[r.status] = (by[r.status] || 0) + 1; });
      var done = ['Delivered', 'Closed', 'Completed'].reduce(function (a, k) { return a + (by[k] || 0); }, 0), waiting = (by.Requested || 0) + (by['Under review'] || 0);
      var delivered = shown.filter(function (r) { return ['Delivered', 'Closed', 'Completed'].indexOf(r.status) >= 0; }), exp = 0, act = 0, hrs = 0, sv = 0;
      delivered.forEach(function (r) { exp += Number(r.attendees) || 0; act += Number(r.actualAttendees) || 0; hrs += Number(r.hours) || 0; if (r.surveyDone === 'Yes') sv++; });
      var noticeN = shown.filter(function (r) { return r.noticeOk === 'Yes' || r.noticeOk === 'No'; }), noticeOk = noticeN.filter(function (r) { return r.noticeOk === 'Yes'; }).length;
      var flagged = shown.filter(function (r) { return r.flag && ['Completed', 'Rejected'].indexOf(r.status) < 0; });
      var p1 = function (a, b) { return b ? Math.round(a / b * 100) + '%' : '-'; };
      var sups = rdCount(shown, 'supervisor').map(function (x) { var rs = shown.filter(function (r) { return (String(r.supervisor || '').trim() || '(not set)') === x.label; }), d = rs.filter(function (r) { return ['Delivered', 'Closed', 'Completed'].indexOf(r.status) >= 0; }); return { name: x.label, total: rs.length, delivered: d.length, completed: rs.filter(function (r) { return r.status === 'Completed'; }).length, rejected: rs.filter(function (r) { return r.status === 'Rejected'; }).length, att: d.reduce(function (a, r) { return a + (Number(r.actualAttendees) || 0); }, 0), open: rs.filter(function (r) { return ['Completed', 'Rejected'].indexOf(r.status) < 0; }).length }; });
      var trs = rdCount(shown.filter(function (r) { return r.trainer && r.status !== 'Rejected'; }), 'trainer').map(function (x) { var rs = shown.filter(function (r) { return r.trainer === x.label && r.status !== 'Rejected'; }); return { name: x.label, total: rs.length, delivered: rs.filter(function (r) { return ['Delivered', 'Closed', 'Completed'].indexOf(r.status) >= 0; }).length, hours: rs.filter(function (r) { return ['Delivered', 'Closed', 'Completed'].indexOf(r.status) >= 0; }).reduce(function (a, r) { return a + (Number(r.hours) || 0); }, 0) }; });
      body.replaceChildren(
        h('div', { class: 'grid g4 strip' }, kpi('Requests', num(n), p1(done, n) + ' delivered or finished'), kpi('Waiting for a decision', num(waiting), (by.Approved || 0) + ' approved, not scheduled yet'), kpi('Notice rule met', noticeN.length ? p1(noticeOk, noticeN.length) : '-', noticeN.length - noticeOk + ' with short notice'), kpi('Needs follow up', num(flagged.length), 'late or stuck requests')),
        h('div', { class: 'grid g4 strip' }, kpi('Delivered sessions', num(delivered.length), num(hrs) + ' training hours'), kpi('Attendance', exp ? p1(act, exp) : '-', num(act) + ' attended of ' + num(exp) + ' expected'), kpi('Survey follow up', delivered.length ? p1(sv, delivered.length) : '-', sv + ' of ' + delivered.length + ' delivered'), kpi('Rejected', num(by.Rejected || 0), p1(by.Rejected || 0, n) + ' of requests')),
        h('div', { class: 'grid g2' },
          h('div', { class: 'card' }, h('h3', {}, 'Where requests stand'), rdHBars(RD_STATUS.map(function (x) { return { label: x[0], n: by[x[0]] || 0, color: x[1] }; }))),
          h('div', { class: 'card' }, h('h3', {}, 'Requests per month'), rdMonthChart(rdMonths(shown)))),
        h('div', { class: 'grid g2' },
          h('div', { class: 'card' }, h('h3', {}, 'By supervisor'), h('div', { style: 'overflow-x:auto' }, table([{ h: 'Supervisor', k: 'name' }, { h: 'Requests', f: function (r) { return num(r.total); } }, { h: 'Open', f: function (r) { return num(r.open); } }, { h: 'Delivered', f: function (r) { return num(r.delivered); } }, { h: 'Completed', f: function (r) { return num(r.completed); } }, { h: 'Rejected', f: function (r) { return num(r.rejected); } }, { h: 'Attended', f: function (r) { return num(r.att); } }], sups))),
          h('div', { class: 'card' }, h('h3', {}, 'Trainer workload'), trs.length ? table([{ h: 'Trainer', k: 'name' }, { h: 'Assigned', f: function (r) { return num(r.total); } }, { h: 'Delivered', f: function (r) { return num(r.delivered); } }, { h: 'Hours delivered', f: function (r) { return num(r.hours); } }], trs) : h('p', { class: 'sub' }, 'No trainer assigned yet.'))),
        h('div', { class: 'grid g2' },
          h('div', { class: 'card' }, h('h3', {}, 'Top clients'), rdHBars(rdCount(shown, 'client', 8))),
          h('div', { class: 'card' }, h('h3', {}, 'Country, platform and delivery'), h('h4', {}, 'Country'), rdHBars(rdCount(shown, 'country', 6)), h('h4', { style: 'margin-top:10px' }, 'Platform'), rdHBars(rdCount(shown, 'platform', 5)), h('h4', { style: 'margin-top:10px' }, 'Mode and language'), rdHBars(rdCount(shown, 'mode').concat(rdCount(shown, 'language'))))),
        h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', {}, 'Needs follow up (' + flagged.length + ')'), flagged.length ? table([{ h: 'Request', k: 'id' }, { h: 'Client', k: 'client' }, { h: 'Supervisor', k: 'supervisor' }, { h: 'Status', k: 'status' }, { h: 'Training date', f: function (r) { return String(r.preferredStart || '').replace('T', ' '); } }, { h: 'Why', f: function (r) { return r.flag; } }], flagged, function (r) { S.openReq = r.id; location.hash = '#/requests'; }) : h('p', { class: 'sub' }, 'Nothing is late or stuck.')));
    }
    load('requests', 'requests').then(function (rows) {
      ph.remove(); all = (rows || []).map(function (r) { return r.status === 'Certified' ? Object.assign({}, r, { status: 'Completed' }) : r; });
      var uniq = function (k) { var m = {}; all.forEach(function (r) { if (r[k]) m[r[k]] = 1; }); return Object.keys(m).sort(); };
      fill(cSel, 'All countries', uniq('country'), st.country); fill(sSel, 'All supervisors', uniq('supervisor'), st.sup); draw();
    }).catch(function (e) { ph.remove(); body.replaceChildren(h('div', { class: 'empty' }, e.message)); });
  };
  PAGES.settings = function (box) {
    box.appendChild(head(t('settings'), 'Account and preferences'));
    box.appendChild(h('div', { class: 'grid g2' }, h('div', { class: 'card' }, h('h3', {}, 'Account'), h('p', {}, S.user.name + ' · ' + S.user.role), h('p', { class: 'sub' }, S.user.username), h('button', { class: 'btn', onclick: function () { passwordDialog(false); } }, t('changepw'))),
      h('div', { class: 'card' }, h('h3', {}, 'Preferences'), h('div', { style: 'display:flex;gap:8px' }, h('button', { class: 'btn', onclick: function () { toggleTheme(); render(true); } }, 'Theme: ' + S.theme), h('button', { class: 'btn', onclick: toggleLang }, 'Language: ' + S.lang.toUpperCase())))));
    if (lvl() >= 80) feedbackCard(box);
  };
  /** v3.9: what people said about the HUB. Admin and above. */
  function feedbackCard(box) {
    var card = h('div', { class: 'card', style: 'margin-top:14px' }, h('h3', {}, 'User satisfaction'), h('div', { class: 'sk' })); box.appendChild(card);
    load('feedback', 'feedbackSummary', {}, true).then(function (d) {
      var mx = Math.max.apply(null, [1, 2, 3, 4, 5].map(function (k) { return d.byRating[k] || 0; }).concat([1]));
      var dist = [5, 4, 3, 2, 1].map(function (k) { var n = d.byRating[k] || 0; return h('div', { style: 'display:flex;align-items:center;gap:8px;font-size:13px' }, h('span', { style: 'width:44px' }, FACES[k - 1] + ' ' + k), h('div', { style: 'flex:1;background:var(--line);border-radius:6px;height:10px;overflow:hidden' }, h('i', { style: 'display:block;height:100%;width:' + (n / mx * 100) + '%;background:var(--accent, #1f8a9e)' })), h('b', { style: 'width:36px;text-align:right' }, String(n))); });
      card.replaceChildren(h('h3', {}, 'User satisfaction'),
        h('div', { class: 'grid g2' },
          h('div', {}, h('div', { style: 'font-size:34px;font-weight:700' }, d.count ? d.avg.toFixed(2) + ' / 5' : '-'), h('p', { class: 'sub' }, d.count + ' response' + (d.count === 1 ? '' : 's') + (d.byMonth.length ? ' · latest month ' + d.byMonth[d.byMonth.length - 1].month + ': ' + d.byMonth[d.byMonth.length - 1].avg.toFixed(2) : '')), h('div', { style: 'display:flex;flex-direction:column;gap:6px;margin-top:8px' }, dist)),
          h('div', {}, h('h4', {}, 'Latest comments'), d.recent.length ? h('div', { style: 'display:flex;flex-direction:column;gap:8px;max-height:260px;overflow:auto' }, d.recent.slice(0, 20).map(function (x) { return h('div', { style: 'border-top:1px solid var(--line);padding-top:6px;font-size:13px' }, h('b', {}, FACES[x.rating - 1] + ' ' + x.rating + '/5'), ' ', h('span', { class: 'sub' }, x.user + ' · ' + String(x.at).slice(0, 10)), h('div', {}, x.comment)); })) : h('p', { class: 'sub' }, 'No comments yet.'))));
    }).catch(function (e) { card.replaceChildren(h('h3', {}, 'User satisfaction'), h('p', { class: 'sub' }, /Unknown action/i.test(e.message) ? 'Update the backend to v3.9 to collect feedback.' : e.message)); });
  }

  // ---------- v1.1: Assistant control page (Super Admin only). Talks to the assistant backend (ASSISTANT_URL), not to the Hub API.
  function aapi(action, params) {
    if (!CFG.ASSISTANT_URL) return Promise.reject(new Error('ASSISTANT_URL is empty in config.js, so this page cannot reach the assistant.'));
    busy(1);
    return fetch(CFG.ASSISTANT_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action: action, token: S.token }, params || {})), redirect: 'follow' })
      .then(function (r) { return r.json(); }, function () { throw new Error('Could not reach the assistant. Check the connection.'); })
      .then(function (j) {
        if (!j || j.ok === false) { var m = (j && j.error) || 'Request failed'; if (/Unknown action/i.test(m)) m = 'The assistant backend is older than v1.1. Paste the new Chatbot.gs and deploy a new version.'; throw new Error(m); }
        return j;
      })
      .then(function (d) { busy(-1); return d; }, function (e) { busy(-1); throw e; });
  }
  var AS_CATS = { hub_howto: 'Using the Hub', requests_process: 'Training requests', platforms_data: 'Platforms and data', access: 'Access', bug: 'Bug', data: 'Data issue', feature: 'Suggestion', out_of_scope: 'Not answered', ai_error: 'AI error' };
  function asCat(c) { var bad = c === 'ai_error', warn = ['access', 'bug', 'data', 'feature', 'out_of_scope'].indexOf(c) >= 0; return h('span', { class: 'tag ' + (bad ? 'bad' : warn ? 'warn' : 'ok') }, AS_CATS[c] || c); }
  function asWhen(iso) { return iso ? String(iso).replace('T', ' ').slice(0, 16) : '-'; }
  function asCheck(label, checked, hint) { var cb = h('input', { type: 'checkbox', style: 'width:auto;margin-inline-end:8px' }); cb.checked = !!checked; return { el: h('label', { style: 'display:flex;align-items:flex-start;gap:0;margin:8px 0;color:var(--text);font-size:14px;cursor:pointer' }, cb, h('span', {}, label, hint ? h('div', { class: 'sub', style: 'font-size:12.5px;line-height:1.4;margin-top:3px' }, hint) : null)), cb: cb }; }
  function asBars(list, key, labelKey, fmt) {
    var mx = Math.max.apply(null, list.map(function (x) { return x[key]; }).concat([1]));
    return h('div', { style: 'display:flex;flex-direction:column;gap:6px' }, list.map(function (x) {
      return h('div', { style: 'display:flex;align-items:center;gap:8px;font-size:13px' }, h('span', { style: 'width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap', title: String(fmt ? fmt(x[labelKey]) : x[labelKey]) }, fmt ? fmt(x[labelKey]) : String(x[labelKey])),
        h('div', { style: 'flex:1;background:var(--line);border-radius:6px;height:10px;overflow:hidden' }, h('i', { style: 'display:block;height:100%;width:' + Math.round(x[key] / mx * 100) + '%;background:var(--accent, #1f8a9e)' })), h('b', { style: 'width:40px;text-align:end' }, String(x[key])));
    }));
  }
  function asDaily(list) {
    var ns = 'http://www.w3.org/2000/svg', W = 640, H = 120, pad = 22, n = list.length, mx = Math.max.apply(null, list.map(function (x) { return x.n; }).concat([1])), bw = (W - pad) / n;
    var svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Questions per day'); svg.setAttribute('style', 'width:100%;height:auto;display:block');
    function add(tag, attrs, text) { var e = document.createElementNS(ns, tag); Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); }); if (text != null) e.textContent = text; svg.appendChild(e); return e; }
    list.forEach(function (x, i) { var bh = Math.round((H - 26) * x.n / mx); var r = add('rect', { x: pad + i * bw + 1, y: H - 18 - bh, width: Math.max(1, bw - 2), height: Math.max(bh, x.n ? 1 : 0), rx: 2, fill: 'var(--accent, #1f8a9e)' }); r.appendChild(document.createElementNS(ns, 'title')).textContent = x.d + ': ' + x.n; });
    add('text', { x: pad, y: H - 4, 'font-size': 10, fill: 'var(--muted)' }, list[0].d.slice(5)); add('text', { x: W - 2, y: H - 4, 'font-size': 10, 'text-anchor': 'end', fill: 'var(--muted)' }, list[n - 1].d.slice(5)); add('text', { x: 0, y: 10, 'font-size': 10, fill: 'var(--muted)' }, String(mx));
    return svg;
  }
  function asCsv(rows, cols, name) {
    var q = function (v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var txt = '﻿' + cols.map(function (c) { return q(c.h); }).join(',') + '\n' + rows.map(function (r) { return cols.map(function (c) { return q(c.f ? c.f(r) : r[c.k]); }).join(','); }).join('\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }

  PAGES.assistant = function (box) {
    if (!(S.real && S.real.role === 'Super Admin' && !S.viewAs)) { box.appendChild(h('div', { class: 'empty' }, 'Not allowed for your role')); return; }
    var tab = S.asTab || 'settings';
    box.appendChild(head(t('assistant'), 'Control the Hub assistant: switch it on or off, who can use it, what it knows, and what people ask. Super Admin only.'));
    box.appendChild(h('div', { class: 'tabs' }, [['settings', 'Settings'], ['knowledge', 'Knowledge'], ['questions', 'Questions'], ['insights', 'Insights']].map(function (x) { return h('button', { class: tab === x[0] ? 'on' : '', onclick: function () { S.asTab = x[0]; render(true); } }, x[1]); })));
    var body = h('div'); box.appendChild(body);
    ({ settings: asSettings, knowledge: asKnowledge, questions: asQuestions, insights: asInsights })[tab](body);
  };

  function asSettings(body) {
    var ph = skeleton(); body.appendChild(ph);
    aapi('adm_get').then(function (d) { ph.remove(); draw(d); }).catch(fail(body, ph));
    function draw(d) {
      var st = d.settings, mode = st.mode, f = {};
      function txt(k, ph2, max) { var e = h('input', { value: st[k] || '', placeholder: ph2 || '', maxlength: max || 60 }); f[k] = e; return e; }
      function area(k, rows, max, ph2) { var e = h('textarea', { rows: String(rows), maxlength: String(max), placeholder: ph2 || '' }); e.value = st[k] || ''; f[k] = e; return e; }
      function num2(k) { var e = h('input', { type: 'number', min: '0', value: st[k] }); f[k] = e; return e; }
      var segs = [['off', 'Off', 'Hidden for everyone'], ['maintenance', 'Maintenance', 'Visible, shows your notice'], ['on', 'On', 'Working']];
      var segEls = segs.map(function (x) { return h('button', { type: 'button', class: (mode === x[0] ? 'on ' : '') + 'm-' + x[0], 'aria-pressed': mode === x[0] ? 'true' : 'false', title: x[2], onclick: function () { mode = x[0]; segEls.forEach(function (b, i) { b.classList.toggle('on', segs[i][0] === mode); b.setAttribute('aria-pressed', segs[i][0] === mode ? 'true' : 'false'); }); segNote.textContent = segs.filter(function (y) { return y[0] === mode; })[0][2]; } }, x[1]); });
      var segNote = h('span', { class: 'sub', style: 'margin-inline-start:10px' }, segs.filter(function (y) { return y[0] === mode; })[0][2]);
      var roleCbs = d.roles.map(function (r) { return asCheck(r, String(st.roles).split(',').indexOf(r) >= 0); });
      var guest = asCheck('Visitors before sign in', st.guest_enabled === 'true', 'Sign in help only. No AI answers, the request goes to you.');
      var em = asCheck('Email me when a question is escalated', st.email_enabled === 'true', 'The row is always saved in the Escalations tab, with or without email.');
      var lg = asCheck('Save every question with the person\'s name', st.log_questions === 'true', 'Shown in the Questions tab. The assistant tells people their questions are saved.');
      var pendOn = asCheck('Show people what is waiting on them', st.pending_enabled !== 'false', 'The assistant reads the person\'s own requests from the Hub (read only, same view they have in the Hub) and shows the next step for each, with a Walk me through it button. Nothing is changed in the Hub.');
      var pendNames = asCheck('Share client names with the AI', st.pending_names !== 'false', 'Needed to answer by client name. Staff names are never sent. Switch off to send request IDs and statuses only.');
      var chipsOn = asCheck('Show suggested questions', st.chips_enabled !== 'false', 'Off hides the question buttons and the lightbulb list for signed-in people. Visitors still see the sign in help button.');
      var T = d.today, err = h('div', { class: 'err' });
      var save = h('button', { class: 'btn p', onclick: function () {
        err.textContent = '';
        var v = { mode: mode, guest_enabled: guest.cb.checked, email_enabled: em.cb.checked, log_questions: lg.cb.checked, roles: d.roles.filter(function (r, i) { return roleCbs[i].cb.checked; }).join(',') };
        ['notify_email', 'daily_cap', 'email_cap', 'guest_cap', 'hourly_user', 'bot_name', 'bot_name_ar', 'wa', 'welcome_en', 'welcome_ar', 'maint_en', 'maint_ar', 'extra', 'chips_en', 'chips_ar', 'more_en', 'more_ar', 'roleq_en', 'roleq_ar', 'guestchip_en', 'guestchip_ar'].forEach(function (k) { v[k] = f[k].value; });
        v.chips_enabled = chipsOn.cb.checked; v.pending_enabled = pendOn.cb.checked; v.pending_names = pendNames.cb.checked;
        save.disabled = true;
        aapi('adm_set', { values: v }).then(function (r) { save.disabled = false; toast('Saved. People see the change within a minute.'); body.replaceChildren(); draw(Object.assign({}, d, { settings: r.settings })); }).catch(function (e) { save.disabled = false; err.textContent = e.message; });
      } }, 'Save settings');
      body.appendChild(h('div', { class: 'grid g2' },
        h('div', { class: 'card' }, h('h3', {}, 'Status'), h('div', { class: 'tabs sm', style: 'margin:0' }, segEls), segNote,
          h('p', { class: 'sub' }, 'Off hides the assistant for everyone straight away. Maintenance keeps the icon and shows your notice. The code stays in the Hub either way.'),
          h('h3', { style: 'margin-top:18px' }, 'Who can use it'), h('div', { class: 'f' }, roleCbs.map(function (x) { return x.el; }), guest.el)),
        h('div', { class: 'card' }, h('h3', {}, 'Emails and logging'), h('div', { class: 'f' }, em.el, h('label', {}, 'Send escalation emails to'), txt('notify_email', d.scriptEmail ? 'Empty = the address in the Script properties' : 'Email address', 120), lg.el),
          h('h3', { style: 'margin-top:18px' }, 'Limits'), h('div', { class: 'f' }, h('div', { class: 'two' }, h('div', {}, h('label', {}, 'AI answers per day (today ' + T.ai + ')'), num2('daily_cap')), h('div', {}, h('label', {}, 'Emails per day (today ' + T.email + ')'), num2('email_cap'))), h('div', { class: 'two' }, h('div', {}, h('label', {}, 'Visitor requests per day (today ' + T.guest + ')'), num2('guest_cap')), h('div', {}, h('label', {}, 'Questions per person per hour'), num2('hourly_user')))),
          h('p', { class: 'sub', style: 'margin-top:14px' }, 'Model: ' + d.model + ' (set in the Script properties). Backend v' + d.version + '.'))));
      body.appendChild(h('div', { class: 'card', style: 'margin-bottom:14px' }, h('h3', {}, 'Training process help'), h('p', { class: 'sub' }, 'Guides each person through what is pending on their side in Training Requests (review, approval, scheduling, delivery, closing).'), pendOn.el, pendNames.el));
      body.appendChild(h('div', { class: 'card', style: 'margin-bottom:14px' }, h('h3', {}, 'Name and messages'), h('div', { class: 'f' },
        h('div', { class: 'two' }, h('div', {}, h('label', {}, 'Name (English)'), txt('bot_name', 'Spark', 30)), h('div', {}, h('label', {}, 'Name (Arabic)'), txt('bot_name_ar', 'سبارك', 30))),
        h('label', {}, 'WhatsApp number (optional, digits with country code)'), txt('wa', '201001234567', 20),
        h('div', { class: 'two' }, h('div', {}, h('label', {}, 'Welcome message (English). Use {name} for the first name'), area('welcome_en', 3, 400, 'Empty = the default welcome')), h('div', {}, h('label', {}, 'Welcome message (Arabic)'), area('welcome_ar', 3, 400))),
        h('div', { class: 'two' }, h('div', {}, h('label', {}, 'Maintenance notice (English)'), area('maint_en', 2, 300, 'Empty = the default notice')), h('div', {}, h('label', {}, 'Maintenance notice (Arabic)'), area('maint_ar', 2, 300))))));
      var qKeys = ['chips_en', 'chips_ar', 'more_en', 'more_ar', 'roleq_en', 'roleq_ar', 'guestchip_en', 'guestchip_ar'];
      var resetQ = h('button', { type: 'button', class: 'btn', onclick: function () { if (!confirm('Fill the boxes with the built-in questions? Nothing changes until you press Save settings.')) return; qKeys.forEach(function (k) { f[k].value = d.defaults[k] || ''; }); } }, 'Reset to the built-in questions');
      body.appendChild(h('div', { class: 'card', style: 'margin-bottom:14px' }, h('h3', {}, 'Suggested questions'),
        h('p', { class: 'sub' }, 'The buttons people see when they open the assistant. One question per line. Short and specific questions work best. An empty box falls back to the built-in questions; to hide them all, switch the option below off.'),
        h('div', { class: 'f' }, chipsOn.el,
          h('div', { class: 'two' },
            h('div', {}, h('label', {}, 'Shown first (English, up to 8)'), area('chips_en', 5, 1000), h('label', {}, 'In the lightbulb list (English, up to 12)'), area('more_en', 7, 1500), h('label', {}, 'Per role (English). Format: Role = question'), area('roleq_en', 5, 800), h('label', {}, 'Visitor button before sign in (English)'), txt('guestchip_en', '', 100)),
            h('div', {}, h('label', {}, 'Shown first (Arabic, up to 8)'), area('chips_ar', 5, 1000), h('label', {}, 'In the lightbulb list (Arabic, up to 12)'), area('more_ar', 7, 1500), h('label', {}, 'Per role (Arabic). Format: Role = question'), area('roleq_ar', 5, 800), h('label', {}, 'Visitor button before sign in (Arabic)'), txt('guestchip_ar', '', 100))),
          h('p', { class: 'sub', style: 'margin-top:10px' }, 'Roles: ' + d.roles.join(', ') + '. Keep the English role names in both languages.'),
          h('div', {}, resetQ))));
      qKeys.forEach(function (k) { if (/_ar$/.test(k)) f[k].setAttribute('dir', 'auto'); });
      body.appendChild(h('div', { class: 'card', style: 'margin-bottom:14px' }, h('h3', {}, 'Extra instructions'), h('p', { class: 'sub' }, 'Added to every conversation, for tone or rules, for example: "Always mention the Training Kit when someone asks about materials." It cannot override the safety and escalation rules. Put facts in the Knowledge tab, not here.'), h('div', { class: 'f' }, area('extra', 4, 1500))));
      body.appendChild(h('div', { style: 'display:flex;gap:12px;align-items:center;margin-bottom:30px' }, save, err));
    }
  }

  function asKbForm(rec, hint, done) {
    rec = rec || {}; var err = h('div', { class: 'err' }), topic = h('input', { value: rec.topic || '', maxlength: '100', placeholder: 'For example: Ramadan support hours' }), cont = h('textarea', { rows: '9', maxlength: '4000', placeholder: 'Write it as a plain fact the assistant can repeat. One topic per row.' }); cont.value = rec.content || '';
    var act = asCheck('Active (the assistant uses it)', rec.active !== false), m;
    var del = rec.id ? h('button', { class: 'btn', style: 'color:var(--bad)', onclick: function () { if (!confirm('Delete this topic? You can restore built-in topics later, but not your own.')) return; aapi('adm_kb_delete', { id: rec.id }).then(function () { m.remove(); toast('Deleted'); done(); }).catch(function (e) { err.textContent = e.message; }); } }, 'Delete') : null;
    m = modal(h('div', { class: 'f' }, h('h3', {}, rec.id ? 'Edit topic' : 'Add topic'), hint ? h('div', { class: 'card', style: 'margin:8px 0' }, hint) : null, h('label', {}, 'Topic'), topic, h('label', {}, 'Content'), cont, act.el, err,
      h('div', { style: 'margin-top:14px;display:flex;gap:8px;justify-content:space-between' }, h('div', {}, del), h('div', { style: 'display:flex;gap:8px' }, h('button', { class: 'btn', onclick: function () { m.remove(); } }, 'Cancel'), h('button', { class: 'btn p', onclick: function () {
        err.textContent = ''; aapi('adm_kb_save', { record: { id: rec.id, topic: topic.value, content: cont.value, active: act.cb.checked } }).then(function () { m.remove(); toast('Saved. The assistant uses it from the next question.'); done(); }).catch(function (e) { err.textContent = e.message; });
      } }, 'Save')))));
    return m;
  }

  function asKnowledge(body) {
    var ph = skeleton(), q = ''; body.appendChild(ph);
    function load2() { aapi('adm_kb_list').then(function (d) { ph.remove(); body.replaceChildren(); draw(d); }).catch(fail(body, ph)); }
    load2();
    function draw(d) {
      var pctUsed = Math.round(100 * d.chars / d.max), list = h('div'), search = h('input', { type: 'search', placeholder: 'Search topics', 'aria-label': 'Search topics', style: 'max-width:280px', value: q });
      body.appendChild(h('div', { class: 'card', style: 'margin-bottom:14px' }, h('h3', {}, 'How to control what the assistant knows'),
        h('ul', { style: 'margin:0;padding-inline-start:20px;line-height:1.7' },
          h('li', {}, 'Each row is one fact. Every active row is sent to the assistant with each question, so it answers only from these rows.'),
          h('li', {}, 'Edit a row to fix a wrong answer. Switch a row off to hide it without deleting. Add a topic when people ask something that is missing.'),
          h('li', {}, 'Changes apply from the next question. Use Questions, then "Not answered only", to see what to add.'),
          h('li', {}, 'Keep each row short and factual. Do not paste passwords, personal data or client records.'))));
      body.appendChild(h('div', { class: 'filters', style: 'display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px' }, search, h('button', { class: 'btn p', onclick: function () { asKbForm({}, null, function () { q = ''; load2(); }); } }, '+ Add topic'),
        h('button', { class: 'btn', title: 'Brings back built-in topics you deleted. Topics you edited are not changed.', onclick: function () { aapi('adm_kb_restore').then(function (r) { toast(r.added ? r.added + ' built-in topics restored' : 'Nothing to restore'); load2(); }).catch(function (e) { toast(e.message, true); }); } }, 'Restore built-in topics'),
        h('span', { class: 'tag ' + (pctUsed > 90 ? 'bad' : pctUsed > 75 ? 'warn' : 'ok') }, d.chars.toLocaleString() + ' of ' + d.max.toLocaleString() + ' characters used'), h('span', { class: 'sub' }, d.rows.length + ' topics')));
      body.appendChild(list);
      function paint() {
        var key = q.toLowerCase(), rows = d.rows.filter(function (r) { return !key || (r.topic + ' ' + r.content).toLowerCase().indexOf(key) >= 0; });
        list.replaceChildren(h('div', { class: 'card' }, rows.length ? table([{ h: 'Topic', k: 'topic' }, { h: 'Content', f: function (r) { return h('span', { class: 'sub', title: r.content }, r.content.length > 110 ? r.content.slice(0, 110) + '...' : r.content); } }, { h: 'Source', k: 'source' }, { h: 'Updated', f: function (r) { return asWhen(r.updated); } }, { h: 'Status', f: function (r) { return h('span', { class: 'tag ' + (r.active ? 'ok' : '') }, r.active ? 'Active' : 'Off'); } }], rows, function (r) { asKbForm(r, null, load2); }) : h('div', { class: 'empty' }, 'No topics match')));
      }
      search.addEventListener('input', function () { q = search.value; paint(); }); paint();
    }
  }

  function asQuestions(body) {
    var F = S.asQ || (S.asQ = { days: 14, q: '', cat: '', fb: '', user: '', unanswered: false }), rows = [], total = 0;
    function ctl(el, k, ev) { el.addEventListener(ev || 'change', function () { F[k] = el.type === 'checkbox' ? el.checked : el.value; if (k === 'q' || k === 'user') return; run(true); }); return el; }
    var sel = function (k, opts) { return ctl(h('select', { 'aria-label': k, class: 'viewas' }, opts.map(function (o) { return h('option', { value: o[0], selected: String(F[k]) === String(o[0]) }, o[1]); })), k); };
    var qi = h('input', { type: 'search', placeholder: 'Search question or answer', value: F.q, style: 'min-width:220px' }), ui = h('input', { type: 'search', placeholder: 'Person', value: F.user, style: 'width:140px' });
    [[qi, 'q'], [ui, 'user']].forEach(function (p) { ctl(p[0], p[1], 'input'); p[0].addEventListener('keydown', function (e) { if (e.key === 'Enter') run(true); }); });
    var un = h('input', { type: 'checkbox' }); un.checked = F.unanswered; ctl(un, 'unanswered');
    body.appendChild(h('div', { class: 'filters', style: 'display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px' },
      sel('days', [[1, 'Last day'], [7, 'Last 7 days'], [14, 'Last 14 days'], [30, 'Last 30 days'], [90, 'Last 90 days']]),
      sel('cat', [['', 'All categories']].concat(Object.keys(AS_CATS).map(function (k) { return [k, AS_CATS[k]]; }))), sel('fb', [['', 'Any feedback'], ['up', 'Helpful'], ['down', 'Not helpful']]),
      qi, ui, h('label', { style: 'display:flex;gap:6px;align-items:center;font-size:13px' }, un, 'Not answered only'), h('button', { class: 'btn', onclick: function () { run(true); } }, 'Search'),
      h('button', { class: 'btn', onclick: function () { asCsv(rows, [{ h: 'Time', k: 'time' }, { h: 'Name', k: 'name' }, { h: 'Username', k: 'username' }, { h: 'Role', k: 'role' }, { h: 'Page', k: 'page' }, { h: 'Question', k: 'question' }, { h: 'Answer', k: 'reply' }, { h: 'Category', k: 'category' }, { h: 'Feedback', k: 'fb' }], 'assistant-questions.csv'); } }, t('export'))));
    var out = h('div'); body.appendChild(out);
    function detail(r) {
      var m = modal(h('div', {}, h('h3', {}, 'Question'), h('p', { style: 'white-space:pre-wrap' }, r.question), h('h3', {}, 'Assistant answer'), h('div', { class: 'card', style: 'white-space:pre-wrap;margin-bottom:10px' }, r.reply),
        h('p', { class: 'sub' }, (r.name || 'Visitor') + (r.role ? ' · ' + r.role : '') + ' · ' + asWhen(r.time) + ' · page ' + (r.page || '-') + ' · ' + r.lang.toUpperCase() + (r.escId ? ' · ' + r.escId : '')),
        h('div', { style: 'display:flex;gap:8px;align-items:center' }, asCat(r.category), r.fb ? h('span', { class: 'tag ' + (r.fb === 'up' ? 'ok' : 'bad') }, r.fb === 'up' ? 'Helpful' : 'Not helpful') : null),
        h('div', { style: 'margin-top:14px;display:flex;gap:8px;justify-content:flex-end' }, h('button', { class: 'btn', onclick: function () { m.remove(); } }, 'Close'),
          h('button', { class: 'btn p', onclick: function () { m.remove(); asKbForm({ topic: r.question.slice(0, 100), content: '' }, h('div', {}, h('b', {}, 'The assistant answered: '), r.reply.slice(0, 400)), function () { S.asTab = 'knowledge'; render(true); }); } }, 'Add to knowledge'))));
    }
    function paint() {
      out.replaceChildren(h('p', { class: 'sub' }, total + ' question' + (total === 1 ? '' : 's') + (total > rows.length ? ', showing the newest ' + rows.length : '')),
        h('div', { class: 'card' }, rows.length ? table([{ h: 'When', f: function (r) { return asWhen(r.time); }, nw: true }, { h: 'Person', f: function (r) { return (r.name || 'Visitor') + (r.role && r.mode !== 'guest' ? ' (' + r.role + ')' : ''); } }, { h: 'Question', f: function (r) { return h('span', { title: r.question }, r.question.length > 90 ? r.question.slice(0, 90) + '...' : r.question); } }, { h: 'Category', f: function (r) { return asCat(r.category); } }, { h: 'Feedback', f: function (r) { return r.fb ? h('span', { class: 'tag ' + (r.fb === 'up' ? 'ok' : 'bad') }, r.fb === 'up' ? 'Helpful' : 'Not helpful') : ''; } }], rows, detail, { sortable: false }) : h('div', { class: 'empty' }, 'No questions match these filters')),
        total > rows.length ? h('div', { style: 'text-align:center;margin:12px' }, h('button', { class: 'btn', onclick: function () { run(false); } }, 'Load more')) : null);
    }
    function run(reset) {
      if (reset) { rows = []; }
      out.replaceChildren(skeleton());
      aapi('adm_questions', { days: Number(F.days), q: F.q, cat: F.cat, fb: F.fb, user: F.user, unanswered: !!F.unanswered, offset: rows.length, limit: 100 }).then(function (d) { rows = rows.concat(d.rows); total = d.total; paint(); }).catch(function (e) { out.replaceChildren(h('div', { class: 'card' }, h('b', {}, 'Could not load questions'), h('p', { class: 'sub' }, e.message))); });
    }
    run(true);
  }

  function asInsights(body) {
    var days = S.asDays || 30, sel = h('select', { class: 'viewas', 'aria-label': 'Period', onchange: function () { S.asDays = Number(sel.value); render(true); } }, [7, 30, 90].map(function (d) { return h('option', { value: d, selected: d === days }, 'Last ' + d + ' days'); }));
    body.appendChild(h('div', { style: 'display:flex;justify-content:flex-end;margin:-6px 0 10px' }, sel));
    var ph = skeleton(); body.appendChild(ph);
    aapi('adm_stats', { days: days }).then(function (d) {
      ph.remove(); var T = d.totals, votes = T.up + T.down;
      body.appendChild(h('div', { class: 'grid g4 strip' }, kpi('Questions', num(T.questions), 'last ' + d.days + ' days'), kpi('People', num(T.people), T.guests ? num(T.guests) + ' from the login page' : 'who asked'),
        kpi('Helpful', T.helpful == null ? '-' : Math.round(T.helpful * 100) + '%', votes ? num(votes) + ' vote' + (votes === 1 ? '' : 's') : 'no votes yet'), kpi('Escalated to you', num(T.escalated), T.questions ? Math.round(100 * T.escalated / T.questions) + '% of questions' : '')));
      if (!T.questions) { body.appendChild(h('div', { class: 'card' }, h('div', { class: 'empty' }, 'No questions yet in this period. Turn the assistant on in Settings and ask it something.'))); return; }
      body.appendChild(h('div', { class: 'grid g2' }, h('div', { class: 'card' }, h('h3', {}, 'Questions per day'), asDaily(d.daily)), h('div', { class: 'card' }, h('h3', {}, 'What people ask about'), asBars(d.categories, 'n', 'c', function (c) { return AS_CATS[c] || c; }))));
      body.appendChild(h('div', { class: 'card', style: 'margin-bottom:14px' }, h('h3', {}, 'Most asked questions'), table([{ h: 'Times', f: function (r) { return String(r.n); } }, { h: 'Question', k: 'q' }, { h: 'Category', f: function (r) { return asCat(r.cat); } }, { h: 'Last asked', f: function (r) { return asWhen(r.last); }, nw: true }], d.top)));
      body.appendChild(h('div', { class: 'card', style: 'margin-bottom:14px' }, h('h3', {}, 'Not answered: add these to the knowledge'), d.unanswered.length ? table([{ h: 'Times', f: function (r) { return String(r.n); } }, { h: 'Question', k: 'q' }, { h: '', f: function (r) { return h('button', { class: 'btn', onclick: function (e) { e.stopPropagation(); asKbForm({ topic: r.q.slice(0, 100), content: '' }, null, function () { S.asTab = 'knowledge'; render(true); }); } }, 'Add to knowledge'); } }], d.unanswered) : h('div', { class: 'empty' }, 'Every question was answered')));
      body.appendChild(h('div', { class: 'grid g2' },
        h('div', { class: 'card' }, h('h3', {}, 'Marked not helpful'), d.thumbsDown.length ? table([{ h: 'When', f: function (r) { return asWhen(r.time); }, nw: true }, { h: 'Person', k: 'name' }, { h: 'Question', k: 'q' }], d.thumbsDown) : h('div', { class: 'empty' }, 'Nothing marked not helpful')),
        h('div', { class: 'card' }, h('h3', {}, 'Who asks the most'), table([{ h: 'Person', f: function (r) { return r.name; } }, { h: 'Role', k: 'role' }, { h: 'Questions', f: function (r) { return String(r.n); } }, { h: 'Last', f: function (r) { return asWhen(r.last); }, nw: true }], d.users))));
      body.appendChild(h('div', { class: 'card', style: 'margin-bottom:30px' }, h('h3', {}, 'Pages where people ask'), asBars(d.pages, 'n', 'page'), d.note ? h('p', { class: 'sub' }, d.note) : null));
    }).catch(fail(body, ph));
  }

  // ---------- router / render
  function route() { var p = ((location.hash || '#/dashboard').replace('#/', '') || 'dashboard').split('/'), r = p[0]; if (r === 'certificates') r = 'academies'; if (r === 'platforms') { r = 'academies'; p[1] = 'performance'; } S.route = PAGES[r] ? r : 'dashboard'; if (isHidden(S.route) && !showDev(S.route) && S.route !== 'dashboard') S.route = 'dashboard'; S.sub = S.route === 'academies' ? (['elearning', 'enrichment', 'performance'].indexOf(p[1]) >= 0 ? p[1] : 'accreditation') : ''; }
  function render(quiet) {
    applyPrefs(); var root = document.getElementById('app'); root.replaceChildren(); route();
    if (!S.token) { root.appendChild(loginView()); return; }
    if (!S.user) {
      var cu = null; try { cu = JSON.parse(ls('pshub.user') || 'null'); } catch (e) { cu = null; }
      if (cu && cu.username && cu.role) { // v3.12: open at once with the last known profile, confirm it with the server in the background
        S.user = S.real = cu; if (!S._meChecked) { S._meChecked = true; api('me').then(function (u) { var changed = JSON.stringify(u) !== JSON.stringify(cu); S.user = S.real = u; ls('pshub.user', JSON.stringify(u)); if (changed) render(true); }).catch(function () { }); }
      } else { root.appendChild(h('div', { class: 'login' }, h('div', { class: 'box' }, 'Loading...'))); api('me').then(function (u) { S.user = S.real = u; ls('pshub.user', JSON.stringify(u)); render(); }).catch(function () { doLogout(true); }); return; }
    }
    var sh = shell(); if (quiet) sh.main.setAttribute('data-quiet', '1'); root.appendChild(sh.el);
    if (S.user.mustChange) { passwordDialog(true); return; }
    PAGES[S.route](sh.main); track(); startPresence(); maybeAskFeedback(); maybeStartTour();
  }
  /** v2.0: who is online. Shown to every signed in person. Hidden until the server answers, so an older backend never shows a wrong number. */

  // ---------- v3.9: satisfaction survey (one question, optional comment) and the bell sound
  var FB_TXT = {
    en: { title: 'How satisfied are you with PS Training HUB?', hint: 'Choose one', more: 'Anything you would like to share? (optional)', ph: 'Your comment helps us improve the HUB', send: 'Send', later: 'Not now', thanks: 'Thank you for your feedback', pick: 'Choose a rating first', labels: ['Very unsatisfied', 'Unsatisfied', 'Neutral', 'Satisfied', 'Very satisfied'] },
    ar: { title: 'ما مدى رضاك عن PS Training HUB؟', hint: 'اختر تقييمًا واحدًا', more: 'هل تود مشاركة أي ملاحظة؟ (اختياري)', ph: 'ملاحظتك تساعدنا على تحسين المنصة', send: 'إرسال', later: 'لاحقًا', thanks: 'شكرًا لك على ملاحظاتك', pick: 'اختر التقييم أولًا', labels: ['غير راضٍ إطلاقًا', 'غير راضٍ', 'محايد', 'راضٍ', 'راضٍ جدًا'] }
  };
  var FACES = ['\u{1F61E}', '\u{1F641}', '\u{1F610}', '\u{1F642}', '\u{1F929}'];
  function feedbackDialog(onDone) {
    var L = FB_TXT[S.lang] || FB_TXT.en, pick = 0, err = h('div', { class: 'err', style: 'color:var(--bad);min-height:18px' }), m;
    var btns = FACES.map(function (f, i) { var b = h('button', { type: 'button', class: 'fbstar', 'aria-label': (i + 1) + ' - ' + L.labels[i], title: L.labels[i], onclick: function () { pick = i + 1; btns.forEach(function (x, j) { x.classList.toggle('on', j === i); x.setAttribute('aria-pressed', j === i ? 'true' : 'false'); }); lab.textContent = L.labels[i]; err.textContent = ''; } }, h('span', { class: 'fbface' }, f), h('small', {}, String(i + 1))); b.setAttribute('aria-pressed', 'false'); return b; });
    var lab = h('div', { class: 'sub', style: 'text-align:center;min-height:20px' }, L.hint), txt = h('textarea', { rows: '3', maxlength: '1000', placeholder: L.ph, style: 'width:100%' });
    m = modal(h('div', { class: 'f', dir: S.lang === 'ar' ? 'rtl' : 'ltr' }, h('h3', {}, L.title), h('div', { class: 'fbrow', role: 'group', 'aria-label': L.title }, btns), lab,
      h('label', {}, L.more), txt, err,
      h('div', { style: 'display:flex;gap:8px;justify-content:flex-end;margin-top:12px' }, h('button', { class: 'btn', onclick: function () { m.remove(); if (onDone) onDone(false); } }, L.later),
        h('button', { class: 'btn p', onclick: function () {
          if (!pick) { err.textContent = L.pick; return; }
          api('submitFeedback', { rating: pick, comment: txt.value, page: S.route || '' }).then(function () { m.remove(); toast(L.thanks); S.fbLast = new Date().toISOString(); S.cache.feedback = null; if (onDone) onDone(true); }).catch(function (e) { err.textContent = e.message; });
        } }, L.send))));
    return m;
  }
  /** Ask once per session, after a short while, when the person has never rated or last rated over 30 days ago. A snooze of 7 days is kept on this device. */
  function maybeAskFeedback() {
    if (S._fbAsked || !S.user || S.user.mustChange || S.viewAs) return; S._fbAsked = true;
    var snooze = Number(ls('psh.fb.snooze') || 0); if (snooze && Date.now() < snooze) return;
    setTimeout(function () { api('feedbackMine').then(function (d) {
      var last = d && d.lastAt ? Date.parse(d.lastAt) : 0; S.fbLast = d && d.lastAt || '';
      if (last && Date.now() - last < 30 * 864e5) return;
      setTimeout(function () { if (!S.token || document.querySelector('.modal') || (S.fbLast && Date.now() - Date.parse(S.fbLast) < 30 * 864e5)) return; ls('psh.fb.snooze', String(Date.now() + 864e5)); feedbackDialog(function (sent) { if (!sent) ls('psh.fb.snooze', String(Date.now() + 7 * 864e5)); }); }, 13000);
    }).catch(function () { /* older backend: no survey */ }); }, 12000);
  }
  /** Bell sound: a soft two note chime made in the browser (no audio file). Browsers only allow sound after the person has clicked or typed once. */
  function soundOn() { return ls('psh.notif.sound') !== 'off'; }
  function audioCtx() {
    if (!S._ac) { try { var AC = window.AudioContext || window.webkitAudioContext; if (AC) S._ac = new AC(); } catch (e) { S._ac = null; } }
    return S._ac;
  }
  function chime() {
    var ac = audioCtx(); if (!ac) return false;
    try {
      if (ac.state === 'suspended') ac.resume();
      var t0 = ac.currentTime + 0.02;
      [[880, 0], [1318.5, 0.16]].forEach(function (n) {
        [[1, 0.5], [2.01, 0.18], [3.2, 0.07]].forEach(function (p) {
          var o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = n[0] * p[0];
          g.gain.setValueAtTime(0.0001, t0 + n[1]); g.gain.exponentialRampToValueAtTime(0.18 * p[1], t0 + n[1] + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t0 + n[1] + 1.1);
          o.connect(g); g.connect(ac.destination); o.start(t0 + n[1]); o.stop(t0 + n[1] + 1.2);
        });
      });
      return true;
    } catch (e) { return false; }
  }
  function unlockAudio() { var ac = audioCtx(); if (ac && ac.state === 'suspended') ac.resume(); document.removeEventListener('pointerdown', unlockAudio); document.removeEventListener('keydown', unlockAudio); }
  document.addEventListener('pointerdown', unlockAudio); document.addEventListener('keydown', unlockAudio);
  /** v2.4: notification bell (what needs this user's attention). Items come from the backend; "unseen" is remembered in this browser. */
  function seenIds() { try { return JSON.parse(localStorage.getItem('psh.notif.seen') || '[]'); } catch (e) { return []; } }
  /** v3.8: date and time of a notification in Cairo time. Older backends send a date only, which is shown without a time. */
  function notifWhen(at) {
    if (!at) return '';
    var iso = String(at), hasTime = iso.indexOf('T') > 0, d = new Date(iso);
    if (isNaN(d)) return '';
    try { return new Intl.DateTimeFormat('en-GB', hasTime ? { timeZone: 'Africa/Cairo', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true } : { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' }).format(d).replace(',', hasTime ? ' at' : ','); } catch (e) { return iso.slice(0, 16).replace('T', ' '); }
  }
  function bellChip() {
    var items = S.cache.notif || [], seen = seenIds(), unseen = items.filter(function (i) { return seen.indexOf(i.id) < 0; }).length;
    var list = h('div', { class: 'menu nlist', hidden: true }, h('div', { class: 'ohead', style: 'display:flex;justify-content:space-between;align-items:center;gap:8px' }, h('span', {}, 'Needs your attention (' + items.length + ')'), h('button', { class: 'btn', style: 'padding:2px 8px;font-size:12px', title: 'Notification sound', 'aria-pressed': soundOn() ? 'true' : 'false', onclick: function (e) { e.stopPropagation(); ls('psh.notif.sound', soundOn() ? 'off' : 'on'); if (soundOn()) chime(); e.currentTarget.textContent = soundOn() ? 'Sound: on' : 'Sound: off'; e.currentTarget.setAttribute('aria-pressed', soundOn() ? 'true' : 'false'); } }, soundOn() ? 'Sound: on' : 'Sound: off')),
      items.length ? items.slice(0, 15).map(function (i) { return h('a', { class: 'nitem ' + i.level, href: '#/requests', onclick: function () { S.openReq = i.requestId; list.hidden = true; if (location.hash === '#/requests') render(true); } }, i.text, notifWhen(i.at) ? h('small', { class: 'ntime', style: 'display:block;margin-top:3px;font-size:11.5px;opacity:.7' }, notifWhen(i.at) + (String(i.at).indexOf('T') > 0 ? ' (Cairo)' : '')) : null); }) : h('div', { class: 'sub', style: 'padding:12px' }, 'Nothing needs your attention.'));
    var badge = unseen ? h('b', { class: 'bn' }, String(unseen)) : null;
    var btn = h('button', { class: 'pill bell', title: 'Notifications', 'aria-label': 'Notifications, ' + items.length, onclick: function (e) { e.stopPropagation(); list.hidden = !list.hidden; if (!list.hidden) { try { localStorage.setItem('psh.notif.seen', JSON.stringify(items.map(function (i) { return i.id; }))); } catch (x) { /* storage unavailable */ } if (badge) badge.remove(); } } }, svgIcon('bell'), badge);
    return h('div', { id: 'bellwrap', class: 'onwrap' }, btn, list);
  }
  function loadNotif() {
    if (!S.user || S._notifBusy) return; S._notifBusy = true;
    api('notifications', { _quiet: true }).then(function (d) { var known = S._notifIds || null, now = (d || []).map(function (i) { return i.id; }), seen = seenIds(); S._notifIds = now; if (known && soundOn() && now.some(function (id) { return known.indexOf(id) < 0 && seen.indexOf(id) < 0; })) chime(); S.cache.notif = d; S._notifBusy = false; var w = document.getElementById('bellwrap'); if (w) w.replaceWith(bellChip()); }).catch(function () { S._notifBusy = false; });
  }
  document.addEventListener('click', function (e) { var w = document.getElementById('bellwrap'); if (w && !w.contains(e.target)) { var l = w.querySelector('.nlist'); if (l) l.hidden = true; } });
  setInterval(function () { S.cache.notif = null; loadNotif(); }, 120000);
  function onlineChip() {
    var o = S.online; if (!o) return h('span', { id: 'onwrap', class: 'onwrap', hidden: true });
    var list = h('div', { class: 'menu olist' }, h('div', { class: 'ohead' }, t('onlinenow') + ' (' + o.count + ')'),
      o.users.map(function (u) { return h('div', { class: 'orow' }, h('i', { class: 'odot' }), h('span', {}, u.name), h('small', {}, u.role)); }));
    list.hidden = !S.onlineOpen;
    var btn = h('button', { class: 'pill online', title: t('onlinenow'), 'aria-label': o.count + ' ' + t('online'), onclick: function (e) { e.stopPropagation(); S.onlineOpen = !S.onlineOpen; list.hidden = !S.onlineOpen; if (S.onlineOpen) ping(true); } },
      h('i', { class: 'odot' }), h('b', {}, String(o.count)), h('span', {}, ' ' + t('online')));
    return h('div', { id: 'onwrap', class: 'onwrap' }, btn, list);
  }
  function paintOnline() { var w = document.getElementById('onwrap'); if (w) w.replaceWith(onlineChip()); }
  /** Quiet heartbeat: no progress bar. Throttled to once a minute unless forced; repeats every 3 minutes while the tab is visible. */
  function ping(force) {
    if (!S.token || !S.user || S.user.mustChange) return;
    if (!force && Date.now() - (S.lastPing || 0) < 60000) return; S.lastPing = Date.now();
    if (MOCK) { mockApi('ping', {}).then(function (d) { S.online = d; paintOnline(); }); return; }
    fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'ping', token: S.token }), redirect: 'follow' })
      .then(function (r) { return r.json(); }).then(function (j) { if (j && j.ok) { S.online = j.data; paintOnline(); } }).catch(function () { });
  }
  function startPresence() {
    if (!S._pingFirst) { S._pingFirst = true; setTimeout(function () { ping(); }, 5000); } else ping();
    if (S.presenceTimer) return;
    S.presenceTimer = setInterval(function () { if (document.visibilityState === 'visible') ping(true); }, 180000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') ping(); });
    document.addEventListener('click', function () { if (S.onlineOpen) { S.onlineOpen = false; var w = document.getElementById('onwrap'); var l = w && w.querySelector('.olist'); if (l) l.hidden = true; } });
  }
  /** v1.9: tells the server which page was opened (page name only, nothing else). Fire and forget, no progress bar. */
  function track() {
    if (MOCK || !S.token || S.viewAs || !S.user || S.user.mustChange) return;
    var key = S.route + (S.sub ? '/' + S.sub : ''); if (S.lastTrack === key) return; S.lastTrack = key;
    try { fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'track', token: S.token, page: key }), redirect: 'follow', keepalive: true }).catch(function () { }); } catch (e) { }
  }
  window.addEventListener('hashchange', render);
  document.addEventListener('keydown', function (e) {
    var tg = e.target, typing = tg && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName);
    if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) { var q = document.getElementById('gsearch'); if (q) { e.preventDefault(); q.focus(); q.select(); } }
  });

  // ---------- demo data (only used when API_URL is empty or "mock")
  function mockApi(action, p) {
    var sup = ['Rehab Negm', 'Wafaa Ibrahim', 'Abdelaziz Shahin', 'Tamer Lithey'];
    var D = {
      login: function () { if (p.username === 'demo' && p.password === 'demo') return { token: 'demo', user: { id: 'U1', username: 'demo', name: 'Demo Admin', role: 'Super Admin', email: 'demo@example.com', mustChange: false } }; throw new Error('Invalid username or password'); },
      me: function () { return { id: 'U1', username: 'demo', name: 'Demo Admin', role: 'Super Admin', email: 'demo@example.com', mustChange: false }; }, logout: function () { return true; }, changePassword: function () { return { token: 'demo' }; },
      summary: function () { return { clients: 462, byPath: [{ path: 'Teacher', people: 30893, valid: 15228, expired: 15665, validPct: 0.493, asOf: '2026-11-09' }, { path: 'Admin', people: 2416, valid: 1128, expired: 1288, validPct: 0.467, asOf: '2026-11-09' }, { path: 'School', people: 486, valid: 274, expired: 212, validPct: 0.564, asOf: '2026-11-09' }, { path: 'Other', people: 67, valid: 18, expired: 49, validPct: 0.269, asOf: '2026-11-09' }], bySupervisor: [].concat.apply([], PATHS.map(function (pp, i) { return sup.map(function (s, j) { var v = 200 + j * 80 + i * 10, e = 150 + j * 20; return { supervisor: s, path: pp, people: v + e, valid: v, expired: e, validPct: v / (v + e) }; }); })), kpi: sup.map(function (s, j) { return { supervisor: s, schools: 60 - j * 8, L1: 9 - j * 2, L2: 4 - j, L3: Math.max(0, 1 - j + 1), L1pct: (9 - j * 2) / (60 - j * 8), L2pct: (4 - j) / (60 - j * 8), L3pct: Math.max(0, 2 - j) / (60 - j * 8), score5pct: Math.max(0, 0.05 - j * 0.014) }; }) }; },
      hub: function () { return { summary: D.summary(), links: [{ group: 'Training', title: 'Training requests', url: '#/requests', minRole: 'PS Supervisor' }, { group: 'Platforms', title: 'Accreditation admin', url: 'https://accreditation.classera.com', minRole: 'PS Supervisor' }, { group: 'Platforms', title: 'PS CRM', url: 'https://ps-crm.classera.com', minRole: 'PS Supervisor' }] }; },
      clients: function () { return sup.map(function (s, i) { return { 'Project Name': 'Demo School ' + (i + 1), 'Assigned To': s, Country: i % 2 ? 'Egypt' : 'Saudi Arabia', Status: 'In Progress', 'Classera Plan': 'Classera Pro', Students: 800 + i * 50, Teachers: 70 + i, 'School Group ID': 5600 + i }; }); },
      schoolFile: function () {
        var cols = 16, mk = function (plat, n) { var rows = []; for (var i = 0; i < n; i++) rows.push(['2026-27', String(p.gid * 10), p.gid, 'Al Noor Boys School', 'Demo group', 'Saudi Arabia', i % 5 ? 'Student' : 'Teacher', 'Demo learner ' + (i + 1), i % 5 ? '' : 'teacher' + i + '@example.com', plat + ' course ' + (1 + i % 3), 'General', ['Certified', 'Passed', 'In progress', 'Inactive'][i % 4], (i * 7 % 100) + '%', '2026-10-' + ('0' + (1 + i % 28)).slice(-2), '', i % 4 === 0 ? 'Yes' : '']); return rows; };
        return { cols: [], platforms: { eLearning: mk('eLearning', 12), Enrichment: mk('Enrichment', 20), Accreditation: mk('Accreditation', 4) }, gid: p.gid, groupName: 'Demo group', total: 36 };
      },
      schoolList: function () {
        var out = [], gid = (p.gids || [])[0] || '1001', nm = ['Al Noor Boys', 'Al Noor Girls', 'Al Noor Primary', 'Al Noor Secondary', 'Al Noor International']; nm.forEach(function (n, i) { out.push({ sid: String(gid * 10 + i), name: n + ' School', gid: String(gid), group: 'Demo group', country: 'Saudi Arabia' }); }); return { schools: out };
      },
      schoolfact: function () {
        var gl = (p.gids && p.gids.length ? p.gids : ['1001']), rows = [], schools = {}, users = {}, mons = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'], f = p.platform === 'Accreditation' ? 0.2 : p.platform === 'Enrichment' ? 1.4 : 1, ctry = { '1001': 'Saudi Arabia', '1002': 'Egypt', '1003': 'Kuwait', '1004': 'UAE' };
        gl.forEach(function (g, gx) { [0, 1, 2].forEach(function (si) { var sid = String(g * 10 + si); if (p.sids && p.sids.length && p.sids.indexOf(sid) < 0) return; schools[sid] = ['Demo school ' + (gx + 1) + '.' + (si + 1), String(g), ctry[g] || 'Saudi Arabia']; users[sid] = Math.round(300 * f / (si + 1));
          mons.forEach(function (m, mi) { ['Teacher', 'Admin'].forEach(function (role, ri) { var tot = Math.round((40 + mi * 12) * f * (3 - si) / (ri + 1)), c = Math.round(tot * 0.26), ps = Math.round(tot * 0.08), ip = Math.round(tot * 0.38), ia = Math.round(tot * 0.07); rows.push([m, sid, String(g), role, c, ps, ip, ia, Math.max(tot - c - ps - ip - ia, 0)]); }); }); }); });
        return { platform: p.platform, ay: p.ay || '2026-27', rows: rows, schools: schools, users: users };
      },
      perf: function () {
        var sh = [['1001', 'Al Noor Schools', 'Saudi Arabia', sup[0]], ['1002', 'Future Academy', 'Egypt', sup[1]], ['1003', 'Bright Minds', 'Kuwait', sup[0]], ['1004', 'Horizon Group', 'UAE', sup[2]]], fact = [], groups = [], totals = [], courses = [];
        ['eLearning', 'Enrichment'].forEach(function (pl) { fact.push([pl, '2026-27', '2026-12', 'x', 'Teacher', 1, 1, 1, 1, 1]); sh.forEach(function (g, i) { groups.push([pl, '2026-27', g[0], g[1], g[2], g[3], 900 - i * 150, 3]); }); totals.push({ platform: pl, ay: '2026-27', enrollments: 3500, users: 2700, schools: 12, groups: 4, certified: 900, completed: 1200 }); courses.push([pl, '2026-27', pl + ' course A', 'General', 300, 100, 400, 50, 50, 900, 700]); });
        return { asOf: '2026-12-13', inactiveMonths: 6, aggAsOf: '2026-12-13', aggTo: { eLearning: '2026-12-13', Enrichment: '2026-12-13', Accreditation: '2026-12-13' }, fact: fact, groups: groups, courses: courses, totals: totals };
      },
      clientPop: function () {
        if (!S.mockPop) { var gn = ['Al Noor Schools', 'Future Leaders Group', 'Nile Academy', 'Horizon Schools']; S.mockPop = []; for (var i = 0; i < 28; i++) { var g = 1 + (i % 4), st = 400 + (i * 137) % 900, te = Math.round(st / 12); S.mockPop.push({ projectId: 'PRJ-DEMO' + (100 + i), name: gn[g - 1] + ' - Campus ' + (Math.floor(i / 4) + 1), gid: String(g), supervisor: sup[i % 4], country: i % 2 ? 'Egypt' : 'Saudi Arabia', status: 'In Progress', plan: 'Classera Pro', schools: 1, crm: { students: st, teachers: te, admins: 3, others: 0 }, eff: { students: st, teachers: te, admins: 3, others: 0 }, edited: false, updatedBy: '', updatedAt: '', canEdit: true }); } }
        return { rows: JSON.parse(JSON.stringify(S.mockPop)), canEdit: true, fields: ['students', 'teachers', 'admins', 'others'] };
      },
      saveClientPop: function () {
        D.clientPop(); var F = ['students', 'teachers', 'admins', 'others'], res = { dryRun: !!p.dryRun, changes: [], rejected: [], unchanged: 0 }, by = {}; S.mockPop.forEach(function (r) { by[r.projectId] = r; });
        (p.rows || []).forEach(function (x) { var r = by[x.projectId]; if (!r) { res.rejected.push({ projectId: x.projectId, reason: 'Project ID not found in the CRM list' }); return; }
          var diff = []; F.forEach(function (f) { var v = x.reset ? r.crm[f] : x[f]; if (v === '' || v == null) return; var n = Number(v); if (isNaN(n) || n < 0) return; if (n !== r.eff[f]) diff.push({ field: f, from: r.eff[f], to: n }); });
          if (!diff.length) { res.unchanged++; return; } res.changes.push({ projectId: x.projectId, name: r.name, reset: !!x.reset, diff: diff });
          if (!p.dryRun) { diff.forEach(function (d) { r.eff[d.field] = d.to; }); r.edited = F.some(function (f) { return r.eff[f] !== r.crm[f]; }); r.updatedBy = 'demo'; r.updatedAt = new Date().toISOString(); } });
        if (!p.dryRun) res.saved = res.changes.length; return res;
      },
      certs: function () {
        if (!S.mockCerts) { var P = ['Teacher', 'Teacher', 'Teacher', 'Admin', 'School', 'Other'], C = ['Saudi Arabia', 'Egypt', 'Iraq'], R = ['Teacher', 'System Admin', 'Principal'], CO = { Teacher: 'Classera Accreditation Program - Novice teacher', Admin: 'Accreditation Certificate - Practitioner Admin', School: 'Silver Tech School', Other: 'Activation Supervisor' }, rows = [];
          for (var i = 0; i < 900; i++) { var pth = P[i % 6], y = 2022 + (i % 5), mo = 1 + (i * 7) % 12, d = new Date(Date.UTC(y, mo - 1, 10)), ex = new Date(Date.UTC(y + 3, mo - 1, 10)); var crs = pth === 'School' ? ['Silver', 'Gold', 'Diamond'][i % 3] + ' Tech School' : CO[pth]; rows.push({ name: 'Person ' + i, role: R[i % 3], path: pth, schoolId: 'S' + (i % 120), school: 'Demo School ' + (i % 120), country: C[i % 3], course: crs, issueDate: d.toISOString().slice(0, 10), expiresOn: ex.toISOString().slice(0, 10), status: ex > new Date() ? 'Valid' : 'Expired', supervisor: sup[i % 4] }); }
          S.mockCerts = rows; }
        var f = p.filter || {}, q = (f.q || '').toLowerCase(), sc = (f.school || '').toLowerCase(), base = S.mockCerts;
        if (S.viewAs && S.viewAs.role === 'PS Supervisor' && S.viewAs.name) base = base.filter(function (r) { return r.supervisor === S.viewAs.name; });
        var rows = base.filter(function (r) { return mi(f.path, r.path) && mi(f.status, r.status) && mi(f.role, r.role) && mi(f.country, r.country) && mi(f.course, r.course) && mi(f.supervisor, r.supervisor) && (!sc || r.school.toLowerCase().indexOf(sc) >= 0) && (!f.issuedFrom || r.issueDate >= f.issuedFrom) && (!f.issuedTo || r.issueDate <= f.issuedTo) && (!f.expFrom || r.expiresOn >= f.expFrom) && (!f.expTo || r.expiresOn <= f.expTo) && (!q || [r.name, r.school, r.course, r.role, r.country].join(' ').toLowerCase().indexOf(q) >= 0); });
        var by = {}, lv = {}, sch = {}, valid = 0; rows.forEach(function (r) { var b = by[r.path] = by[r.path] || { total: 0, valid: 0, expired: 0 }; b.total++; if (r.status === 'Valid') { b.valid++; valid++; } else b.expired++; if (r.path === 'School') { var k = r.course.split(' ')[0], l = lv[k] = lv[k] || { total: 0, valid: 0 }; l.total++; if (r.status === 'Valid') { l.valid++; sch[r.schoolId] = 1; } } });
        var per = p.per || 50, page = p.page || 1, uq = function (k) { return Object.keys(base.reduce(function (a, r) { a[r[k]] = 1; return a; }, {})).sort(); };
        var out = { rows: rows.slice((page - 1) * per, page * per), total: rows.length, page: page, per: per, summary: { total: rows.length, valid: valid, expired: rows.length - valid, byPath: by, schoolLevels: lv, validSchools: Object.keys(sch).length } };
        if (p.facets) out.facets = { paths: uq('path'), roles: uq('role'), countries: uq('country'), supervisors: uq('supervisor'), courses: uq('course') };
        return out; },      enrolls: function () {
        if (!S.mockEnr) { var P = ['Teacher', 'Teacher', 'Teacher', 'Admin', 'School', 'Other'], C = ['Saudi Arabia', 'Egypt', 'Iraq'], R = ['Teacher', 'System Admin', 'Principal'], ST = ['Certified', 'Passed, no certificate', 'In progress', 'Enrolled', 'Enrolled', 'In progress'], rows = [];
          for (var i = 0; i < 1500; i++) { var d = new Date(Date.UTC(2023 + (i % 4), (i * 5) % 12, 1 + i % 27)); rows.push({ name: 'Person ' + (i % 900), role: R[i % 3], path: P[i % 6], schoolId: 'S' + (i % 120), school: 'Demo School ' + (i % 120), country: C[i % 3], course: P[i % 6] === 'School' ? ['Silver', 'Gold', 'Diamond'][i % 3] + ' Tech School' : 'Accreditation course ' + P[i % 6], enrollDate: d.toISOString().slice(0, 10), lastProgress: i % 4 ? d.toISOString().slice(0, 10) : '', state: ST[i % 6], certified: ST[i % 6] === 'Certified' ? 'Yes' : 'No', supervisor: sup[i % 4] }); }
          S.mockEnr = rows; }
        var f = p.filter || {}, q = (f.q || '').toLowerCase(), sc = (f.school || '').toLowerCase(), base = S.mockEnr;
        if (S.viewAs && S.viewAs.role === 'PS Supervisor' && S.viewAs.name) base = base.filter(function (r) { return r.supervisor === S.viewAs.name; });
        var rows2 = base.filter(function (r) { return mi(f.path, r.path) && mi(f.state, r.state) && mi(f.role, r.role) && mi(f.country, r.country) && mi(f.course, r.course) && mi(f.supervisor, r.supervisor) && (!sc || r.school.toLowerCase().indexOf(sc) >= 0) && (!f.enrolledFrom || r.enrollDate >= f.enrolledFrom) && (!f.enrolledTo || r.enrollDate <= f.enrolledTo) && (!q || [r.name, r.school, r.course, r.role, r.country].join(' ').toLowerCase().indexOf(q) >= 0); });
        var bs = {}, bp = {}; rows2.forEach(function (r) { bs[r.state] = (bs[r.state] || 0) + 1; var b = bp[r.path] = bp[r.path] || { total: 0, certified: 0 }; b.total++; if (r.certified === 'Yes') b.certified++; });
        var per = p.per || 50, page = p.page || 1, uq = function (k) { return Object.keys(base.reduce(function (a, r) { a[r[k]] = 1; return a; }, {})).sort(); };
        var out = { rows: rows2.slice((page - 1) * per, page * per), total: rows2.length, page: page, per: per, summary: { total: rows2.length, byState: bs, byPath: bp }, scope: { available: base.length } };
        if (p.facets) out.facets = { paths: uq('path'), roles: uq('role'), countries: uq('country'), supervisors: uq('supervisor'), courses: uq('course'), states: uq('state') };
        return out; },
      requests: function () {
        if (!S.mockReq) {
          var cl = [['Demo School', 'KSA'], ['Sample Academy', 'Egypt'], ['Example Schools', 'KSA'], ['Test Group', 'UAE']], au = ['Teacher', 'School Admin', 'Teacher, Academic Supervisor'], sv = ['Rehab Negm', 'Hanan Fayad', 'Abdelaziz Shahin'], stt = ['Requested', 'Approved', 'Approved', 'Delivered', 'Closed', 'Under review'];
          S.mockReq = []; for (var i = 1; i <= 12; i++) { var c = cl[i % 4], d = new Date(Date.UTC(2026, 11, 1 + (i % 9), 10 + (i % 3) * 2, 0)).toISOString().slice(0, 16); S.mockReq.push({ id: 'TR' + String(i).padStart(3, '0'), client: c[0], country: c[1], platform: 'eLearning', audience: au[i % 3], preferredStart: d, hours: String(1 + (i % 2)), mode: 'Online', language: i % 4 ? 'Arabic' : 'English', noticeOk: i % 3 ? 'Yes' : 'No', attendees: String(20 + i * 3), supervisor: sv[i % 3], trainer: sv[(i + 1) % 3], status: stt[i % 6] }); }
        }
        return S.mockReq;
      },
      saveRequest: function () { var r = p.record; if (r.id) { D.requests().forEach(function (x) { if (x.id === r.id) Object.keys(r).forEach(function (k) { x[k] = r[k]; }); }); return r; } r.id = 'TR00' + (D.requests().length + 1); r.status = 'Requested'; r.noticeOk = 'Yes'; D.requests().push(r); return r; },
      bulkStatus: function () { var n = 0; D.requests().forEach(function (r) { if (p.ids.indexOf(r.id) >= 0) { r.status = p.status; n++; } }); return { status: p.status, done: n, total: p.ids.length, results: p.ids.map(function (id) { return { id: id, ok: true, message: '' }; }) }; },
      deleteRequest: function () { S.mockReq = D.requests().filter(function (r) { return r.id !== p.id; }); return true; },
      setRequestStatus: function () { D.requests().forEach(function (r) { if (r.id === p.id) r.status = p.status; }); return true; },
      actions: function () { return S.mockAct = S.mockAct || [{ id: 'A001', title: 'Follow up on training request', assignee: 'demo', status: 'Open', dueDate: '2026-11-01' }]; }, saveAction: function () { D.actions().push(Object.assign({ id: 'A00' + (D.actions().length + 1) }, p.record)); return true; },
      platfact: function () { var plat = p.platform || 'Accreditation', base = { eLearning: [150, 230, 700, 880, 860, 700], Accreditation: [420, 560, 1300, 1750, 1700, 1420], Enrichment: [70, 90, 350, 470, 460, 370] }[plat] || [100, 100, 100, 100, 100, 100], gids = ['1001', '1002', '1003', '1004'], rows = [], mons = ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'], sh = [0.4, 0.28, 0.18, 0.14], roles = ['Teacher', 'Admin', 'School leader'], rs = [0.6, 0.25, 0.15];
        mons.forEach(function (m, mi) { gids.forEach(function (g, gi) { roles.forEach(function (r, ri) { var tot = Math.round(base[mi] * sh[gi] * rs[ri]), c = Math.round(tot * 0.26), ps = Math.round(tot * 0.08), ip = Math.round(tot * 0.38), ia = Math.round(tot * 0.07); rows.push(['2026-27', m, g, r, c, ps, ip, ia, Math.max(tot - c - ps - ip - ia, 0)]); }); }); });
        var groups = {}; [['1001', 'Al Noor Schools', 'Saudi Arabia', sup[0]], ['1002', 'Future Academy', 'Egypt', sup[1]], ['1003', 'Bright Minds', 'Kuwait', sup[0]], ['1004', 'Horizon Group', 'UAE', sup[2]]].forEach(function (g) { groups[g[0]] = [g[1], g[2], g[3]]; });
        return { platform: plat, ay: '2026-27', years: ['2026-27'], rows: rows, groups: groups, pop: { '1001': [9200, 780, 90, 20], '1002': [6100, 520, 60, 10], '1003': [3300, 270, 30, 5], '1004': [2400, 190, 25, 5] }, aggTo: '2026-12-13' }; },
      track: function () { return true; },
      feedbackMine: function () { return { lastAt: '' }; }, submitFeedback: function () { return { ok: true }; },
      feedbackSummary: function () { return { count: 12, avg: 4.4, byRating: { 1: 0, 2: 1, 3: 1, 4: 4, 5: 6 }, byMonth: [{ month: '2026-12', count: 12, avg: 4.4 }], recent: [{ id: 'F0001', at: '2026-12-09T10:00:00Z', user: 'Demo', role: 'Supervisor', rating: 5, comment: 'Easy to use', page: 'requests' }] }; },
      ping: function () { return { count: 4, minutes: 7, users: [{ name: 'Ahmad Alghzaly', role: 'Executive' }, { name: 'Demo Admin', role: 'Super Admin' }, { name: 'Sara Baker', role: 'Manager' }, { name: 'Walid Abdelmoeen', role: 'PS Supervisor' }] }; },
      usage: function (p) {
        var n = p.days || 30, daily = [], i, seed = 7, rnd = function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
        for (i = n - 1; i >= 0; i--) { var dt = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10), lg = Math.round(rnd() * 14), vw = lg * (3 + Math.round(rnd() * 6)); daily.push({ d: dt, logins: lg, views: vw, users: Math.min(lg, 9) }); }
        var pg = [['dashboard', 412], ['academies/accreditation', 305], ['academies/performance', 198], ['events', 143], ['reports', 87], ['users', 41], ['settings', 22]].map(function (x) { return { page: x[0], views: x[1], users: Math.max(2, Math.round(x[1] / 40)) }; });
        var names = [['Rehab Negm', 'PS Supervisor'], ['Wafaa Ibrahim', 'PS Supervisor'], ['Abdelaziz Shahin', 'PS Supervisor'], ['Tamer Lithey', 'PS Supervisor'], ['Demo Manager', 'Manager'], ['Demo Admin', 'Super Admin'], ['Demo Idle', 'Manager'], ['Demo New', 'PS Supervisor']];
        var ppl = names.map(function (x, k) { var never = k === 7, idle = k === 6, last = never ? '' : new Date(Date.now() - (idle ? 45 : k * 0.6) * 86400000).toISOString(); return { username: x[0].toLowerCase().replace(/ /g, '.'), name: x[0], role: x[1], lastLogin: last, lastSeen: last, logins: never ? 0 : 20 - k * 2, views: never ? 0 : 160 - k * 18, topPage: never ? '' : pg[k % 4].page, failed: k === 3 ? 2 : 0, neverLoggedIn: never }; });
        return { days: n, asOf: new Date().toISOString(), tiles: { active7: 6, active30: 7, logins: 146, failed: 3, views: 1208, never: 1, users: 8 }, daily: daily, pages: pg, people: ppl,
          security: [{ time: new Date().toISOString(), user: 'tamer.lithey', action: 'login_failed', detail: '' }, { time: new Date(Date.now() - 3600000).toISOString(), user: 'demo.admin', action: 'export', detail: 'certs' }, { time: new Date(Date.now() - 86400000).toISOString(), user: 'demo.admin', action: 'reset_password', detail: 'demo.new' }], note: 'Page tracking starts the day v1.9 is deployed; logins come from the Audit tab and go back further.' };
      },
      groupsAdmin: function () { return { canEdit: true, supervisors: sup, pipelineNote: 'Platform pages follow the change now. Certificate and enrollment rows and supervisor totals update on the next pipeline run.', groups: [['1001', 'Al Noor Schools', 'Saudi Arabia', sup[0], 'CRM', 4200, 12], ['1002', 'Future Academy', 'Egypt', 'Unmapped', 'Unmapped', 900, 3], ['1003', 'Bright Minds', 'Kuwait', 'Shared', 'Shared', 1500, 5], ['1004', 'Horizon Group', 'UAE', sup[1], 'Manual', 2600, 8]].map(function (r) { return { gid: r[0], gname: r[1], country: r[2], supervisor: r[3], source: r[4], crmOwners: r[4] === 'Shared' ? ['A', 'B'] : [], users: r[5], schools: r[6], platforms: 'eLearning, Accreditation' }; }) }; },
      saveGroupAssign: function () { return { changed: (p.gids || []).length, supervisor: p.supervisor }; },
      users: function () {
        if (!S.mockUsers) {
          S.mockUsers = [{ id: 'U1', username: 'demo', name: 'Demo Admin', role: 'Super Admin', email: 'demo@example.com', active: 'TRUE', manager: 'Demo Head', region: 'Training Unit', title: 'PS Training Lead' }, { id: 'U90', username: 'demo.gm', name: 'Demo GM', role: 'Executive', email: '', active: 'TRUE', manager: '', region: '', title: 'Vertical GM' }, { id: 'U91', username: 'demo.head', name: 'Demo Head', role: 'Executive', email: '', active: 'TRUE', manager: 'Demo GM', region: '', title: 'Partner Success Head' }];
          var regs = ['Central Region', 'Eastern Region', 'Western Region', 'Egypt Region'], team = ['Rehab Negm', 'Wafaa Ibrahim', 'Tamer Lithey', 'Abdelaziz Shahin', 'Hanan Fayad', 'Dalia Elmelegy', 'Rabab Farouk', 'Fatma Mansour', 'Rasha Elesawy', 'Ahmad Abusaleem', 'Amr Magdy', 'Samah Darwish'];
          team.forEach(function (n, i) { var isRM = i < 4; S.mockUsers.push({ id: 'U' + (i + 2), username: 'sup' + i, name: n, role: isRM ? 'Manager' : 'PS Supervisor', email: '', active: 'TRUE', manager: isRM ? 'Demo Head' : team[i % 4], region: regs[i % 4], title: isRM ? 'Region Manager' : 'Senior Partner Success Supervisor' }); });
          S.mockUsers.push({ id: 'U99', username: 'new.person', name: 'New Person', role: 'PS Supervisor', email: '', active: 'TRUE', manager: '', region: '', title: '' });
        }
        return S.mockUsers;
      },
      team: function () { return { regions: ['Coordinator', 'Central Region', 'Eastern Region', 'Western Region', 'Egypt Region', 'Training Unit'], people: D.users().filter(function (x) { return x.active !== 'FALSE'; }).map(function (x) { return { username: x.username, name: x.name, role: x.role, title: x.title, region: x.region, manager: x.manager }; }) }; },
      saveUser: function () { var r = p.record || {}, u = D.users().filter(function (x) { return x.id === r.id; })[0]; if (u) Object.keys(r).forEach(function (k) { if (k !== 'id') u[k] = r[k]; }); else if (r.username) D.users().push(Object.assign({ id: 'U' + (100 + D.users().length), email: '', active: 'TRUE' }, r)); return { temporaryPassword: u ? null : 'Demo-Temp-123' }; },
      saveOrg: function () { var ch = [], rej = [], un = 0; (p.rows || []).forEach(function (r) { var u = D.users().filter(function (x) { return x.username === r.username || x.name === r.name; })[0]; if (!u) { rej.push({ who: r.username || r.name, reason: 'No user with this username or name' }); return; } var diff = []; [['manager', 'Direct manager'], ['region', 'Region'], ['title', 'Title']].forEach(function (f) { if (r[f[0]] !== undefined && String(u[f[0]] || '') !== r[f[0]]) diff.push({ f: f[1], k: f[0], from: u[f[0]] || '', to: r[f[0]] }); }); if (diff.length) { ch.push({ id: u.id, username: u.username, name: u.name, diff: diff }); if (!p.dryRun) diff.forEach(function (d) { u[d.k] = d.to; }); } else un++; }); return { changes: ch, rejected: rej, unchanged: un, saved: p.dryRun ? 0 : ch.length, dryRun: !!p.dryRun }; }, resetPassword: function () { return { temporaryPassword: 'Demo-Temp-456' }; }, runPipeline: function () { return { certificates: 0 }; }, export: function () { return (p.dataset === 'enrollments' ? D.enrolls : D.certs)({ filter: p.filter, per: 200, page: 1 }).rows; }
    };
    return new Promise(function (res, rej) { setTimeout(function () { try { res(D[action](p)); } catch (e) { rej(e); } }, 120); });
  }

  // ---------- keep long-open tabs current: check for a new release every 10 minutes and when the tab comes back; reload on its own after 6 hours when the tab is hidden
  (function watchVersion() {
    var started = Date.now(), base = null, shown = false, SIX = 6 * 3600 * 1000;
    function tag() { return fetch('app.js', { method: 'HEAD', cache: 'no-cache' }).then(function (r) { return r.ok ? (r.headers.get('etag') || r.headers.get('last-modified') || '') : ''; }).catch(function () { return ''; }); }
    function banner() {
      if (shown) return; shown = true;
      var b = h('div', { class: 'toast', style: 'position:fixed;inset-inline:auto 16px;bottom:16px;z-index:9999;display:flex;gap:10px;align-items:center;pointer-events:auto', role: 'status' }, 'A new version of the Hub is ready.', h('button', { class: 'btn p', onclick: function () { location.reload(); } }, 'Reload now'));
      document.body.appendChild(b);
    }
    function busy() { return !!document.querySelector('.cpin.dirty'); } // unsaved Client data edits
    function check() {
      if (Date.now() - started > ((window.PSHUB && window.PSHUB.RELOAD_AFTER_MS) || SIX) && document.hidden && !busy()) { location.reload(); return; }
      tag().then(function (t) { if (!t) return; if (base === null) { base = t; return; } if (t !== base) { if (document.hidden && !busy()) location.reload(); else banner(); } });
    }
    tag().then(function (t) { base = t || null; });
    setInterval(check, (window.PSHUB && window.PSHUB.WATCH_MS) || 10 * 60 * 1000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
  })();

  // ---------- boot
  initPrefs();
  S.token = ls('pshub.token') || ss('pshub.token');
  render();
})();

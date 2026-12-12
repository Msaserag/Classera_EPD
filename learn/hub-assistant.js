/* PS Hub Assistant (Spark) v1.3. v1.3: shows what is waiting on the person (from the Hub) with next steps, and a guided answer. v1.1. v1.1: reads its settings from the server (on, maintenance or off, name, welcome text, WhatsApp), thumbs up/down on answers, and stays hidden unless the server says it is on. One file, no dependencies. Renders in a Shadow DOM.
 * Load once per page:  <script src="hub-assistant.js" defer></script>
 * Settings (config.js):  window.PSHUB.ASSISTANT_URL  (Apps Script /exec URL, empty = assistant is off)
 *                        window.PSHUB.ASSISTANT_WA   (WhatsApp number, digits only with country code, optional)
 * Or data attributes on the script tag: data-endpoint, data-wa, data-name, data-name-ar, data-side (auto|right|left),
 * data-app-selector (default ".shell": present when the member is signed in), data-token-key (default "pshub.token").
 */
(function () {
  'use strict';
  if (window.__hubAssistant) return; window.__hubAssistant = true;
  var me = document.currentScript, D = (me && me.dataset) || {}, CFG = window.PSHUB || {};
  var ENDPOINT = D.endpoint || CFG.ASSISTANT_URL || '';
  if (!ENDPOINT) { try { console.info('Hub assistant is off (no endpoint).'); } catch (e) { } return; }
  var WA = String(D.wa || CFG.ASSISTANT_WA || '').replace(/\D/g, '');
  var CFGS = null, CFG_AT = 0, CFG_KEY = 'hubbot.cfg'; // server settings: {state: on | maintenance | off, name, nameAr, welcomeEn, welcomeAr, maintEn, maintAr, wa, log}
  var NAME = { en: D.name || 'Spark', ar: D.nameAr || 'سبارك' };
  var SIDE = D.side || 'auto', APP_SEL = D.appSelector === undefined ? '.shell' : D.appSelector, TOKEN_KEY = D.tokenKey || 'pshub.token';
  var REDUCED = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var FINE = !!(window.matchMedia && matchMedia('(pointer: fine)').matches);
  var STORE = 'hubbot.v1';

  /* ---------- text ---------- */
  var T = {
    en: {
      title: 'Hub assistant', sub: function (n) { return n + ' · answers from the Hub guide'; }, open: 'Open the Hub assistant', close: 'Close', fresh: 'New chat', send: 'Send', ph: 'Ask about the Hub...', tips: 'Suggested questions', tipsT: 'Suggested questions',
      hi: function (n, who) { return 'Hi' + (who ? ' ' + who : '') + '! I\'m ' + n + ', your guide in the PS Training HUB. Ask me how something works, or what a status or number means.'; },
      hiGuest: function (n) { return 'Hi, I\'m ' + n + '. I can\'t see the Hub until you sign in, but if you can\'t sign in, tell me and I will pass it to the Hub owner.'; },
      bubble: function (n) { return 'Hi, I\'m ' + n + '. Stuck anywhere in the Hub? Ask me.'; }, bubbleGuest: 'Trouble signing in? Tell me and I will pass it on.',
      foot: 'Answers come from the Hub guide and can be wrong. Do not share passwords or client personal data.', typing: 'Thinking', pendTitle: function (n) { return 'Waiting on you (' + n + ')'; }, pendKinds: { passed: 'session date passed: enter attendees', schedule: 'add the meeting link', review: 'to review', approve: 'to approve', close: 'delivered: follow up and close', other: 'need your attention' }, pendUrgent: 'urgent', pendGo: 'Walk me through it', pendQ: 'What is waiting on me, and what should I do first?', logNote: 'Your questions are saved so the Hub owner can improve the answers.', helpful: 'Was this helpful?', thanks: 'Thanks for the feedback', yes: 'Helpful', no: 'Not helpful', maintDef: 'The assistant is being updated and will be back soon. For urgent help, contact the Hub owner.', eOff: 'The assistant is not available right now.',
      contactIn: 'Phone or email', contactGo: 'Send', contactOk: 'Saved. The Hub owner can now reach you.', contactBad: 'Enter a valid phone number or email.',
      escUser: 'The Hub owner was notified. Add a phone or email if you want the reply outside the Hub (optional).', escGuest: 'Leave a phone or email so the Hub owner can reach you.',
      wa: 'Message on WhatsApp', waText: function (who, q, page, id) { return 'Hi Mahmoud, ' + (who ? 'I am ' + who + ' from the PS Training HUB. ' : 'I am using the PS Training HUB. ') + q + (page ? ' (page ' + page + ')' : '') + (id ? ' Ref ' + id : ''); },
      eNet: 'I could not reach the assistant. Check your connection and try again.', eRate: 'You have sent a lot of messages. Please try again in a while.', eBusy: 'The assistant is busy. Please try again in a moment.',
      eExp: 'Your Hub session has expired. Sign in again to keep chatting.', eGen: 'Something went wrong on my side. Please try again, or contact the Hub owner.',
      chips: ['How do I submit a training request?', 'What do the request statuses mean?', 'How is certificate validity calculated?', 'What are the MTD, QTD and YTD cards?', 'I can\'t sign in'],
      more: ['What do I need before I can mark a request Scheduled?', 'Why is my request still pending?', 'What is the 72 hours notice rule?', 'What does Idle mean on the eLearning page?', 'How do I see certificates expiring soon?', 'How do I change my password?', 'What is the School KPI card?', 'The numbers look wrong'],
      role: { 'PS Supervisor': 'What do I do after my request is Approved?', 'Manager': 'What must I do when I review a request?', 'Admin': 'How do bulk actions work?', 'Super Admin': 'How do bulk actions work?', 'Executive': 'What can I see as an Executive?' }
    },
    ar: {
      title: 'مساعد الـ Hub', sub: function (n) { return n + ' · يجاوب من دليل الـ Hub'; }, open: 'افتح مساعد الـ Hub', close: 'إغلاق', fresh: 'محادثة جديدة', send: 'إرسال', ph: 'اسأل عن الـ Hub...', tips: 'أسئلة مقترحة', tipsT: 'أسئلة مقترحة',
      hi: function (n, who) { return 'أهلاً' + (who ? ' ' + who : '') + '! أنا ' + n + '، دليلك في PS Training HUB. اسألني عن طريقة عمل أي شيء أو معنى أي حالة أو رقم.'; },
      hiGuest: function (n) { return 'أهلاً، أنا ' + n + '. لا أستطيع رؤية الـ Hub قبل تسجيل الدخول، لكن لو عندك مشكلة في الدخول قل لي وسأبلغ بها صاحب الـ Hub.'; },
      bubble: function (n) { return 'أهلاً، أنا ' + n + '. محتاج مساعدة في الـ Hub؟ اسألني.'; }, bubbleGuest: 'مشكلة في تسجيل الدخول؟ قل لي وسأبلغ بها.',
      foot: 'الإجابات من دليل الـ Hub وقد تكون خاطئة. لا تشارك كلمات المرور أو بيانات العملاء الشخصية.', typing: 'جارٍ التفكير', pendTitle: function (n) { return 'مستنيّك (' + n + ')'; }, pendKinds: { passed: 'عدّى ميعادها: سجّل الحضور', schedule: 'ضيف لينك الاجتماع', review: 'للمراجعة', approve: 'للموافقة', close: 'تم التنفيذ: تابع واقفل', other: 'محتاجة تدخلك' }, pendUrgent: 'عاجل', pendGo: 'اشرحلي الخطوات', pendQ: 'إيه المطلوب مني وأعمل إيه الأول؟', logNote: 'يتم حفظ أسئلتك ليتمكن صاحب الـ Hub من تحسين الإجابات.', helpful: 'هل كانت الإجابة مفيدة؟', thanks: 'شكرًا على رأيك', yes: 'مفيدة', no: 'غير مفيدة', maintDef: 'المساعد قيد التحديث وسيعود قريبًا. للمساعدة العاجلة تواصل مع صاحب الـ Hub.', eOff: 'المساعد غير متاح الآن.',
      contactIn: 'رقم هاتف أو إيميل', contactGo: 'إرسال', contactOk: 'تم الحفظ. يستطيع صاحب الـ Hub التواصل معك الآن.', contactBad: 'اكتب رقم هاتف أو إيميل صحيح.',
      escUser: 'تم إبلاغ صاحب الـ Hub. أضف رقم هاتف أو إيميل إن أردت الرد خارج الـ Hub (اختياري).', escGuest: 'اترك رقم هاتف أو إيميل ليتواصل معك صاحب الـ Hub.',
      wa: 'راسلنا على واتساب', waText: function (who, q, page, id) { return 'أهلاً محمود، ' + (who ? 'أنا ' + who + ' من PS Training HUB. ' : 'أستخدم PS Training HUB. ') + q + (page ? ' (صفحة ' + page + ')' : '') + (id ? ' رقم ' + id : ''); },
      eNet: 'لم أستطع الوصول إلى المساعد. تحقق من الاتصال وحاول مرة أخرى.', eRate: 'أرسلت رسائل كثيرة. حاول مرة أخرى بعد قليل.', eBusy: 'المساعد مشغول. حاول بعد لحظات.',
      eExp: 'انتهت جلسة الـ Hub. سجّل الدخول مرة أخرى لتكمل المحادثة.', eGen: 'حدثت مشكلة من جهتي. حاول مرة أخرى أو تواصل مع صاحب الـ Hub.',
      chips: ['كيف أقدّم طلب تدريب؟', 'ماذا تعني حالات الطلب؟', 'كيف تُحسب صلاحية الشهادة؟', 'ما هي بطاقات MTD وQTD وYTD؟', 'لا أستطيع تسجيل الدخول'],
      more: ['ماذا أحتاج قبل نقل الطلب إلى Scheduled؟', 'لماذا طلبي ما زال معلقًا؟', 'ما هي قاعدة مهلة 72 ساعة؟', 'ماذا يعني Idle في صفحة eLearning؟', 'كيف أرى الشهادات التي ستنتهي قريبًا؟', 'كيف أغيّر كلمة المرور؟', 'ما هي بطاقة School KPI؟', 'الأرقام تبدو غير صحيحة'],
      role: { 'PS Supervisor': 'ماذا أفعل بعد اعتماد طلبي Approved؟', 'Manager': 'ماذا يجب أن أفعل عند مراجعة طلب؟', 'Admin': 'كيف تعمل الإجراءات الجماعية؟', 'Super Admin': 'كيف تعمل الإجراءات الجماعية؟', 'Executive': 'ماذا أستطيع أن أرى كتنفيذي؟' }
    }
  };

  /* ---------- helpers ---------- */
  function lang() { var l = (document.documentElement.getAttribute('lang') || 'en').toLowerCase(); return l.indexOf('ar') === 0 ? 'ar' : 'en'; }
  function tx() { return T[lang()]; }
  function nm() { var v = CFGS && (lang() === 'ar' ? CFGS.nameAr : CFGS.name); return v || NAME[lang()]; }
  function waNo() { return String((CFGS && CFGS.wa) || WA || '').replace(/\D/g, ''); }
  function state() { return CFGS ? CFGS.state : 'off'; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function store(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { } }
  function token() { try { return localStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; } }
  function authed() { return !!token() || (APP_SEL ? !!document.querySelector(APP_SEL) : false); }
  function uid() { var a = new Uint8Array(12); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach(function (_, i) { a[i] = Math.random() * 256; }); return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function fixAr(s) { return s.replace(/([؀-ۿ])([A-Za-z0-9])/g, '$1 $2').replace(/([A-Za-z0-9])([؀-ۿ])/g, '$1 $2'); }
  function throttle(fn, ms) { var t = 0, p = false; return function () { if (t) { p = true; return; } fn(); t = setTimeout(function () { t = 0; if (p) { p = false; fn(); } }, ms); }; }
  function pageLabel() { var h = (location.hash || '').replace(/^#\/?/, '').split('?')[0]; return h || 'dashboard'; }

  /* safe mini markdown: **bold**, "- " bullets, "1. " lists. Text is always added with textContent. */
  function inline(parent, s) {
    var parts = s.split(/(\*\*[^*]+\*\*)/);
    parts.forEach(function (p) { if (!p) return; if (/^\*\*[^*]+\*\*$/.test(p)) parent.appendChild(el('strong', '', p.slice(2, -2))); else parent.appendChild(document.createTextNode(p)); });
  }
  function md(container, text) {
    if (lang() === 'ar') text = fixAr(text);
    var lines = String(text).replace(/\r/g, '').split('\n'), list = null, kind = '';
    function close() { list = null; kind = ''; }
    lines.forEach(function (ln) {
      var b = /^\s*[-•*]\s+(.*)$/.exec(ln), n = /^\s*\d+[.)]\s+(.*)$/.exec(ln);
      if (b || n) { var k = b ? 'ul' : 'ol'; if (!list || kind !== k) { list = el(k); kind = k; container.appendChild(list); } var li = el('li'); inline(li, (b || n)[1]); list.appendChild(li); return; }
      close(); if (!ln.trim()) return; var p = el('p'); inline(p, ln.trim()); container.appendChild(p);
    });
  }

  /* ---------- state ---------- */
  var PEND_KEY = 'hubbot.pend';
  var S = { pend: null, open: false, mode: authed() ? 'user' : 'guest', sid: '', msgs: [], busy: false, epoch: 0, user: null, tk: '', tray: false, helloFor: '' };
  function save() { store(STORE, JSON.stringify({ sid: S.sid, mode: S.mode, tk: S.tk, user: S.user, msgs: S.msgs.slice(-60) })); }
  function load() { try { var o = JSON.parse(store(STORE) || 'null'); if (o && o.sid && o.mode === S.mode && o.tk === tkey()) { S.sid = o.sid; S.msgs = o.msgs || []; S.user = o.user || null; } } catch (e) { } if (!S.sid) fresh(true); S.tk = tkey(); }
  function tkey() { var t = token(); return S.mode === 'user' ? t.slice(-10) : 'guest'; }
  function fresh(silent) { S.sid = uid(); S.msgs = []; S.epoch++; S.busy = false; S.tray = false; S.tk = tkey(); if (!silent) { save(); renderAll(); } }

  /* ---------- DOM ---------- */
  var host = el('div'); host.id = 'hub-assistant-host'; host.style.cssText = 'all:initial';
  var root = host.attachShadow({ mode: 'open' });
  var CSS = [
    ':host{all:initial}',
    '*{box-sizing:border-box}',
    '.w{--bg:var(--card,#111b38);--tx:var(--text,#e8edf8);--mu:var(--muted,#8d9bbd);--ln:var(--line,#1d2a4d);--rs:var(--raise,#15203f);--pr:var(--primary,#5b8def);--ac:var(--active,#2f56c4);--tn:var(--tint,rgba(91,141,239,.13));--gd:var(--ok,#2bc4a9);--er:var(--bad,#f2697b);--inp:var(--input,#0d1630);',
    'font-family:var(--font,"IBM Plex Sans","IBM Plex Sans Arabic","Segoe UI",system-ui,Tahoma,Arial,sans-serif);font-size:14px;line-height:1.5;color:var(--tx);position:fixed;z-index:40;bottom:18px;right:18px;direction:ltr}',
    '.w.rtl{direction:rtl}',
    '.w.l{right:auto;left:18px}',
    'button{font:inherit;color:inherit;cursor:pointer}',
    'button:focus-visible,textarea:focus-visible,input:focus-visible{outline:2px solid var(--pr);outline-offset:2px}',
    /* launcher */
    '.fab{position:relative;width:68px;height:68px;border:0;border-radius:50%;background:transparent;padding:0;display:block;animation:fl 3.4s ease-in-out infinite}',
    '.fab svg{width:100%;height:100%;display:block;overflow:visible;filter:drop-shadow(0 8px 14px rgba(0,0,0,.35))}',
    '.badge[hidden],.card[hidden]{display:none}',
    '.badge.pb{background:#e5484d;top:-4px;right:-4px}',
    '.pend{align-self:stretch;margin:8px 0;padding:10px 12px;border-radius:12px;background:rgba(240,138,36,.12);border:1px solid rgba(240,138,36,.45);font-size:13px;line-height:1.45}',
    '.pend h4{margin:0 0 6px;font-size:13px}.pi{padding:3px 0}.pi .al{color:#e5484d;font-weight:700}.pend .chip{margin-top:8px}',
    '.badge{position:absolute;top:-2px;right:-2px;min-width:20px;height:20px;border-radius:10px;background:#f08a24;color:#fff;font-size:12px;font-weight:700;display:grid;place-items:center;border:2px solid var(--bg);padding:0 4px}',
    '.w.open .fab{display:none}',
    '@keyframes fl{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}',
    '@keyframes bl{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.1)}}',
    '@keyframes sc{0%,100%{transform:translateX(-2px)}50%{transform:translateX(2px)}}',
    '.eye{transform-box:fill-box;transform-origin:center;animation:bl 5s infinite}',
    '.rays{opacity:0;transition:opacity .2s}.fab:hover .rays,.flash .rays{opacity:1}',
    '.gl{transition:fill .2s}.fab:hover .gl{fill:#FAC775}.flash .gl{animation:fh .8s}',
    '@keyframes fh{30%{fill:#fff}}',
    '.wink .eye{animation:wk .8s 1}@keyframes wk{35%,55%{transform:scaleY(.1)}}',
    '.scan{animation:none}.think .scan{animation:sc .9s ease-in-out infinite}',
    '.pl{transition:transform .12s ease-out}',
    /* greeting bubble */
    '.bub{position:absolute;bottom:78px;right:0;width:236px;background:var(--bg);color:var(--tx);border:1px solid var(--ln);border-radius:14px;border-bottom-right-radius:4px;padding:10px 30px 10px 12px;box-shadow:0 14px 34px -12px rgba(0,0,0,.55);cursor:pointer;text-align:start;animation:pop .25s both}',
    '.rtl .bub{padding:10px 12px 10px 30px}',
    '.w.l .bub{right:auto;left:0;border-bottom-right-radius:14px;border-bottom-left-radius:4px}',
    '.bub[hidden]{display:none}',
    '.ib[hidden]{display:none}',
    '.bub .x{position:absolute;top:4px;inset-inline-end:4px;width:22px;height:22px;border:0;background:none;color:var(--mu);border-radius:6px;font-size:16px;line-height:1}',
    '.bub .x:hover{background:var(--tn);color:var(--tx)}',
    '@keyframes pop{from{opacity:0;transform:translateY(6px) scale(.97)}to{opacity:1;transform:none}}',
    /* panel */
    '.pnl{display:none;flex-direction:column;width:380px;max-width:calc(100vw - 24px);height:min(600px,calc(100vh - 36px));background:var(--bg);border:1px solid var(--ln);border-radius:16px;box-shadow:0 24px 60px -18px rgba(0,0,0,.65);overflow:hidden;animation:pop .22s both}',
    '.w.open .pnl{display:flex}',
    '.hd{display:flex;align-items:center;gap:10px;padding:12px 12px 12px 14px;background:var(--rs);border-bottom:1px solid var(--ln)}',
    '.hd .av{width:36px;height:36px;flex:none}.hd .av svg{width:100%;height:100%;display:block}',
    '.hd .tt{flex:1;min-width:0}.hd b{display:block;font-size:14.5px;font-weight:600}.hd small{display:block;color:var(--mu);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.ib{border:0;background:none;color:var(--mu);width:32px;height:32px;border-radius:8px;display:grid;place-items:center;padding:0}',
    '.ib:hover{background:var(--tn);color:var(--tx)}.ib svg{width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}',
    '.log{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px;scrollbar-width:thin;scrollbar-color:var(--ln) transparent}',
    '.m{max-width:88%;padding:9px 12px;border-radius:14px;word-wrap:break-word;overflow-wrap:anywhere;unicode-bidi:plaintext}',
    '.m p{margin:0 0 6px}.m p:last-child{margin:0}.m ul,.m ol{margin:4px 0 6px;padding-inline-start:20px}.m li{margin:2px 0}',
    '.m.b{align-self:flex-start;background:var(--rs);border:1px solid var(--ln);border-end-start-radius:4px}',
    '.m.u{align-self:flex-end;background:var(--ac);color:#fff;border-end-end-radius:4px}',
    '.m.err{border-color:var(--er)}',
    '.chips{display:flex;flex-wrap:wrap;gap:6px}',
    '.chip{border:1px solid var(--ln);background:var(--bg);color:var(--tx);border-radius:999px;padding:6px 11px;font-size:12.5px;text-align:start}',
    '.chip:hover{border-color:var(--pr);background:var(--tn)}',
    '.dots{align-self:flex-start;display:flex;gap:4px;padding:11px 14px;background:var(--rs);border:1px solid var(--ln);border-radius:14px;border-end-start-radius:4px}',
    '.dots i{width:6px;height:6px;border-radius:50%;background:var(--mu);animation:db 1.1s infinite}.dots i:nth-child(2){animation-delay:.15s}.dots i:nth-child(3){animation-delay:.3s}',
    '@keyframes db{0%,60%,100%{opacity:.3;transform:none}30%{opacity:1;transform:translateY(-3px)}}',
    '.card{align-self:stretch;border:1px solid var(--ln);background:var(--rs);border-radius:12px;padding:10px 12px;display:grid;gap:8px;font-size:13px}',
    '.card .row{display:flex;gap:6px}',
    '.card input{flex:1;min-width:0;border:1px solid var(--ln);background:var(--inp);color:var(--tx);border-radius:8px;padding:7px 10px;font:inherit;direction:ltr;text-align:start}',
    '.btn{border:1px solid var(--ln);background:var(--bg);border-radius:8px;padding:7px 12px;font-size:13px;font-weight:500}',
    '.btn:hover{border-color:var(--pr)}.btn.p{background:var(--ac);border-color:var(--ac);color:#fff}',
    '.btn.wa{display:inline-flex;align-items:center;gap:6px;text-decoration:none;color:var(--tx);justify-self:start}',
    '.st{min-height:16px;font-size:12.5px;color:var(--mu)}.st.ok{color:var(--gd)}.st.bad{color:var(--er)}',
    '.tray{display:none;border-top:1px solid var(--ln);padding:8px 10px;max-height:34%;overflow:auto;background:var(--rs)}',
    '.tray.on{display:block}.tray .chips{gap:6px}',
    '.ft{border-top:1px solid var(--ln);padding:8px 10px 6px;background:var(--bg)}',
    '.in{display:flex;align-items:flex-end;gap:6px}',
    '.in textarea{flex:1;resize:none;max-height:96px;min-height:38px;border:1px solid var(--ln);background:var(--inp);color:var(--tx);border-radius:10px;padding:8px 10px;font:inherit;line-height:1.4;unicode-bidi:plaintext}',
    '.in .sd{background:var(--ac);color:#fff;width:38px;height:38px}.in .sd:hover{background:var(--pr);color:#fff}.in .sd:disabled{opacity:.5;cursor:default}',
    '.fb{align-self:flex-start;display:flex;align-items:center;gap:6px;font-size:12px;color:var(--mu);margin:-4px 2px 0}',
    '.fb button{border:1px solid var(--ln);background:var(--bg);border-radius:8px;width:30px;height:26px;display:grid;place-items:center;padding:0;color:var(--mu)}',
    '.fb button:hover{border-color:var(--pr);color:var(--tx)}.fb button.on{background:var(--tn);border-color:var(--pr);color:var(--tx)}',
    '.fb svg{width:15px;height:15px;stroke:currentColor;fill:none;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}.fb .dn svg{transform:rotate(180deg)}',
    '.m.note{border-style:dashed}',
    '.dis{margin:6px 2px 0;font-size:11px;color:var(--mu);line-height:1.35}',
    '.rtl .sd svg{transform:scaleX(-1)}',
    /* mobile sheet */
    '@media (max-width:560px){.w{right:12px;bottom:12px}.w.l{right:auto;left:12px}',
    '.w.open,.w.l.open{left:0;right:0;bottom:0}.pnl{width:100%;max-width:none;height:min(82vh,640px);border-radius:16px 16px 0 0;border-inline:0;border-bottom:0;padding-bottom:env(safe-area-inset-bottom)}}',
    '@media (prefers-reduced-motion:reduce){.fab,.eye,.scan,.dots i,.bub,.pnl{animation:none!important}}',
    '@media print{.w{display:none}}'
  ].join('\n');

  var MASCOT = function (cls) {
    return '<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false" class="' + (cls || '') + '">' +
      '<ellipse cx="60" cy="113" rx="22" ry="4" fill="#000" opacity=".2"/>' +
      '<g class="rays" stroke="#EF9F27" stroke-width="4" stroke-linecap="round"><line x1="60" y1="2" x2="60" y2="12"/><line x1="14" y1="22" x2="22" y2="30"/><line x1="106" y1="22" x2="98" y2="30"/><line x1="6" y1="58" x2="16" y2="58"/><line x1="114" y1="58" x2="104" y2="58"/></g>' +
      '<circle class="gl" cx="60" cy="56" r="34" fill="#F5C4B3"/>' +
      '<rect x="44" y="86" width="32" height="12" rx="4" fill="#993C1D"/><rect x="48" y="98" width="24" height="9" rx="4" fill="#712B13"/>' +
      '<ellipse class="eye" cx="48" cy="54" rx="6" ry="7" fill="#fff"/><ellipse class="eye" cx="72" cy="54" rx="6" ry="7" fill="#fff"/>' +
      '<g class="pl"><g class="scan"><circle cx="48" cy="55" r="3.2" fill="#4A1B0C"/><circle cx="72" cy="55" r="3.2" fill="#4A1B0C"/></g></g>' +
      '<path d="M52 70 Q60 77 68 70" fill="none" stroke="#712B13" stroke-width="3" stroke-linecap="round"/>' +
      '</svg>';
  };
  var ICON = {
    close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    fresh: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    send: '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    up: '<svg viewBox="0 0 24 24"><path d="M7 11v9H4v-9h3Zm0 0 4-8c1.7 0 2.5 1.2 2.2 2.6L12.7 9H19a2 2 0 0 1 2 2.3l-1.2 6.5a2 2 0 0 1-2 1.7H7"/></svg>',
    bulb: '<svg viewBox="0 0 24 24"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z"/></svg>',
    wa: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21l1.6-4.6A8.5 8.5 0 1 1 8 19.6L3 21Z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1.3-1.3-2-1-.9.7a3.6 3.6 0 0 1-1.8-1.8l.7-.9-1-2L9 9.5Z"/></svg>'
  };

  var w = el('div', 'w'); var style = el('style'); style.textContent = CSS; root.appendChild(style); root.appendChild(w);
  var fab, bub, bubTx, badge, pbadge, pnl, hdTitle, hdSub, log, tray, ta, sendBtn, dis, freshBtn, closeBtn, bulbBtn, hdAv;

  function build() {
    w.textContent = '';
    bub = el('div', 'bub'); bub.hidden = true; bub.setAttribute('role', 'button'); bub.tabIndex = 0; bubTx = el('span'); var bx = el('button', 'x', '×'); bx.type = 'button'; bx.setAttribute('aria-label', tx().close);
    bub.appendChild(bubTx); bub.appendChild(bx);
    bub.addEventListener('click', function (e) { if (e.target === bx) { hideBubble(); return; } open(); });
    bub.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    fab = el('button', 'fab'); fab.type = 'button'; fab.innerHTML = MASCOT(); fab.addEventListener('click', open);
    badge = el('span', 'badge', '1'); badge.setAttribute('aria-hidden', 'true'); fab.appendChild(badge);
    pbadge = el('span', 'badge pb'); pbadge.setAttribute('aria-hidden', 'true'); pbadge.hidden = true; fab.appendChild(pbadge);
    pnl = el('section', 'pnl'); pnl.setAttribute('role', 'dialog'); pnl.setAttribute('aria-label', tx().title);
    var hd = el('div', 'hd'); hdAv = el('div', 'av'); hdAv.innerHTML = MASCOT();
    var tt = el('div', 'tt'); hdTitle = el('b'); hdSub = el('small'); tt.appendChild(hdTitle); tt.appendChild(hdSub);
    freshBtn = el('button', 'ib'); freshBtn.type = 'button'; freshBtn.innerHTML = ICON.fresh; freshBtn.addEventListener('click', function () { fresh(); });
    closeBtn = el('button', 'ib'); closeBtn.type = 'button'; closeBtn.innerHTML = ICON.close; closeBtn.addEventListener('click', close);
    hd.appendChild(hdAv); hd.appendChild(tt); hd.appendChild(freshBtn); hd.appendChild(closeBtn);
    log = el('div', 'log'); log.setAttribute('role', 'log'); log.setAttribute('aria-live', 'polite');
    tray = el('div', 'tray');
    var ft = el('div', 'ft'), inp = el('div', 'in');
    bulbBtn = el('button', 'ib'); bulbBtn.type = 'button'; bulbBtn.innerHTML = ICON.bulb; bulbBtn.addEventListener('click', function () { S.tray = !S.tray; drawTray(); });
    ta = el('textarea'); ta.rows = 1; ta.maxLength = 1000;
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); sendFromBox(); } else if (e.key === 'Escape') close(); });
    ta.addEventListener('input', function () { ta.style.height = 'auto'; ta.style.height = Math.min(96, ta.scrollHeight) + 'px'; });
    sendBtn = el('button', 'ib sd'); sendBtn.type = 'button'; sendBtn.innerHTML = ICON.send; sendBtn.addEventListener('click', sendFromBox);
    inp.appendChild(bulbBtn); inp.appendChild(ta); inp.appendChild(sendBtn);
    dis = el('div', 'dis'); ft.appendChild(inp); ft.appendChild(dis);
    pnl.appendChild(hd); pnl.appendChild(log); pnl.appendChild(tray); pnl.appendChild(ft);
    pnl.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    w.appendChild(bub); w.appendChild(fab); w.appendChild(pnl);
    labels();
  }
  function labels() {
    var t = tx(); w.classList.toggle('rtl', lang() === 'ar'); w.classList.toggle('l', SIDE === 'left' || (SIDE === 'auto' && lang() === 'ar'));
    fab.setAttribute('aria-label', t.open); pnl.setAttribute('aria-label', t.title); hdTitle.textContent = nm() + ' · ' + t.title; hdSub.textContent = t.sub(nm()).split(' · ')[1] || '';
    freshBtn.setAttribute('aria-label', t.fresh); freshBtn.title = t.fresh; closeBtn.setAttribute('aria-label', t.close); closeBtn.title = t.close;
    bulbBtn.setAttribute('aria-label', t.tips); bulbBtn.title = t.tips; sendBtn.setAttribute('aria-label', t.send); sendBtn.title = t.send;
    ta.placeholder = t.ph; ta.setAttribute('aria-label', t.ph); dis.textContent = t.foot + (CFGS && CFGS.log ? ' ' + t.logNote : ''); bub.querySelector('.x').setAttribute('aria-label', t.close);
    bubTx.textContent = S.mode === 'user' ? t.bubble(nm()) : t.bubbleGuest;
    badge.hidden = !!store('hubbot.opened');
  }

  /* ---------- rendering ---------- */
  function who() { return S.user && S.user.name ? S.user.name.split(/\s+/)[0] : ''; }
  function addChips(parent, list, cls) {
    var box = el('div', 'chips' + (cls ? ' ' + cls : ''));
    list.forEach(function (q) { var b = el('button', 'chip', q); b.type = 'button'; b.addEventListener('click', function () { ask(q); }); box.appendChild(b); });
    parent.appendChild(box); return box;
  }
  // Suggested questions: the server lists (Settings page) win; built-in lists are the fallback for an old backend or an empty list.
  function sv(k) { var a = CFGS && CFGS[k + (lang() === 'ar' ? 'Ar' : 'En')]; return a; }
  function chipsOff() { return !!(CFGS && CFGS.chipsOn === false); }
  function listOr(k, dflt) { var a = sv(k); return (a && a.length) ? a : dflt; }
  function mainChips() { return chipsOff() ? [] : listOr('chips', tx().chips); }
  function moreChips() { return chipsOff() ? [] : listOr('more', tx().more); }
  function guestChip() { var g = CFGS && (lang() === 'ar' ? CFGS.guestChipAr : CFGS.guestChipEn); return g || tx().chips[4]; }
  function suggestions() { var t = tx(), rm = sv('role'), q = S.user && ((rm && rm[S.user.role]) || (!rm || !Object.keys(rm).length ? t.role[S.user.role] : '')); return chipsOff() ? [] : (q ? [q] : []).concat(mainChips()); }
  function renderLog() {
    var t = tx(); log.textContent = '';
    if (state() === 'maintenance') { var mb = el('div', 'm b note'); md(mb, (CFGS && (lang() === 'ar' ? CFGS.maintAr : CFGS.maintEn)) || t.maintDef); log.appendChild(mb); return; }
    var g = el('div', 'm b'), wc = CFGS && (lang() === 'ar' ? CFGS.welcomeAr : CFGS.welcomeEn);
    md(g, wc ? wc.replace(/\{name\}/g, S.mode === 'user' ? who() : '').replace(/\s+([,!.،])/g, '$1').replace(/\s{2,}/g, ' ').trim() : (S.mode === 'user' ? t.hi(nm(), who()) : t.hiGuest(nm()))); log.appendChild(g);
    if (!S.msgs.length && S.mode === 'user' && S.pend && S.pend.count > 0) log.appendChild(pendCard());
    if (!S.msgs.length) { var holder = el('div'); log.appendChild(holder); addChips(holder, S.mode === 'user' ? suggestions() : [guestChip()]); }
    S.msgs.forEach(function (m) { renderMsg(m); });
    if (S.busy) { var d = el('div', 'dots'); d.setAttribute('role', 'status'); d.setAttribute('aria-label', t.typing); d.appendChild(el('i')); d.appendChild(el('i')); d.appendChild(el('i')); log.appendChild(d); }
    log.scrollTop = S.msgs.length ? log.scrollHeight : 0;
  }
  /* v1.3: what is waiting on this person. Read from the server (it asks the Hub with the person's own token); shown only while the chat is empty. */
  function pendCard() {
    var t = tx(), p = S.pend, box = el('div', 'pend'), k = p.kinds;
    if (!k) { k = {}; (p.items || []).forEach(function (o) { k[o.kind] = (k[o.kind] || 0) + 1; }); }
    box.appendChild(el('h4', '', t.pendTitle(p.count)));
    ['passed', 'schedule', 'review', 'approve', 'close', 'other'].forEach(function (key) {
      if (!k[key]) return; var r = el('div', 'pi'); r.appendChild(el('b', key === 'passed' ? 'al' : '', String(k[key]))); r.appendChild(document.createTextNode(' ' + (t.pendKinds[key] || key))); box.appendChild(r);
    });
    var go = el('button', 'chip', t.pendGo); go.type = 'button'; go.addEventListener('click', function () { ask(t.pendQ, { askPending: true }); }); box.appendChild(go);
    return box;
  }
  function pendBadge() { var n = S.pend && S.pend.count || 0; pbadge.textContent = n > 9 ? '9+' : String(n); pbadge.hidden = !(n > 0) || S.open; if (n > 0) badge.hidden = true; }
  function pendReadCache() { try { var c = JSON.parse(store(PEND_KEY) || 'null'); return c && c.k === tkey() + lang() ? c : null; } catch (e) { return null; } }
  var pendFlight = false;
  function loadPending(force) {
    if (S.mode !== 'user' || state() !== 'on' || !(CFGS && CFGS.pendingOn === true) || !token()) { S.pend = null; pendBadge(); return; }
    var c = pendReadCache(); if (c && !S.pend) { S.pend = c.data; pendBadge(); }
    if (!force && c && Date.now() - c.at < 150000) return;
    if (pendFlight) return; pendFlight = true; var ep = S.epoch;
    call({ action: 'pending', token: token(), lang: lang() }).then(function (r) {
      pendFlight = false; if (ep !== S.epoch) return;
      S.pend = { count: r.count || 0, kinds: r.kinds || null, urgent: r.urgent || 0, items: r.items || [], updates: r.updates || [] }; store(PEND_KEY, JSON.stringify({ k: tkey() + lang(), at: Date.now(), data: S.pend })); pendBadge(); if (!S.msgs.length) renderLog();
    }).catch(function () { pendFlight = false; });
  }
  function renderMsg(m) {
    var b = el('div', 'm ' + (m.role === 'user' ? 'u' : 'b') + (m.err ? ' err' : '')); if (m.role === 'user') b.textContent = m.text; else md(b, m.text); log.appendChild(b);
    if (m.card) log.appendChild(makeCard(m));
    if (m.role !== 'user' && m.qid && !m.err) log.appendChild(fbRow(m));
  }
  function fbRow(m) {
    var t = tx(), r = el('div', 'fb');
    r.appendChild(el('span', '', m.fb ? t.thanks : t.helpful));
    [['up', t.yes], ['down', t.no]].forEach(function (o) {
      if (m.fb && m.fb !== o[0]) return;
      var b = el('button', o[0] === 'down' ? 'dn' : ''); b.type = 'button'; b.innerHTML = ICON.up; b.title = o[1]; b.setAttribute('aria-label', o[1]); if (m.fb === o[0]) { b.classList.add('on'); b.disabled = true; }
      b.addEventListener('click', function () { vote(m, o[0]); }); r.appendChild(b);
    });
    return r;
  }
  function vote(m, v) { if (m.fb) return; m.fb = v; save(); renderAll(); call({ action: 'feedback', sessionId: S.sid, qid: m.qid, value: v }).catch(function () { }); }
  function waLink(m) { if (!waNo()) return null; var q = m.q || ''; var a = el('a', 'btn wa'); a.href = 'https://wa.me/' + waNo() + '?text=' + encodeURIComponent(tx().waText(S.user ? S.user.name + ' (' + S.user.role + ')' : '', q, pageLabel(), m.id || '')); a.target = '_blank'; a.rel = 'noopener noreferrer'; a.innerHTML = ICON.wa; a.appendChild(document.createTextNode(' ' + tx().wa)); return a; }
  function makeCard(m) {
    var t = tx(), c = el('div', 'card');
    if (m.card === 'esc') {
      c.appendChild(el('div', '', S.mode === 'user' ? t.escUser : t.escGuest));
      if (m.id) {
        var row = el('div', 'row'), inp = el('input'); inp.type = 'text'; inp.placeholder = t.contactIn; inp.setAttribute('aria-label', t.contactIn); inp.maxLength = 120; inp.inputMode = 'email';
        var go = el('button', 'btn p', t.contactGo); go.type = 'button'; var st = el('div', 'st'); st.setAttribute('role', 'status');
        function submit() { var v = inp.value.trim(); if (!v) return; go.disabled = true; call({ action: 'contact', sessionId: S.sid, escalationId: m.id, contact: v, name: S.user ? S.user.name : '' }).then(function (r) { st.className = 'st ok'; st.textContent = t.contactOk; inp.disabled = true; go.hidden = true; m.done = true; save(); }).catch(function (e) { go.disabled = false; st.className = 'st bad'; st.textContent = e.code === 'bad_contact' ? t.contactBad : errText(e); }); }
        go.addEventListener('click', submit); inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
        row.appendChild(inp); row.appendChild(go); c.appendChild(row); c.appendChild(st);
        if (m.done) { inp.disabled = true; go.hidden = true; st.className = 'st ok'; st.textContent = t.contactOk; }
      }
    }
    var wa = waLink(m); if (wa) c.appendChild(wa);
    if (!c.children.length) c.hidden = true;
    return c;
  }
  function drawTray() {
    tray.textContent = ''; tray.classList.toggle('on', S.tray); bulbBtn.setAttribute('aria-expanded', S.tray ? 'true' : 'false');
    if (S.tray) addChips(tray, (S.mode === 'user' ? suggestions().concat(moreChips()) : [guestChip()]));
  }
  function renderAll() { labels(); renderLog(); drawTray(); var mt = state() === 'maintenance'; ta.disabled = mt; sendBtn.disabled = S.busy || mt; bulbBtn.hidden = mt || (S.mode === 'user' && chipsOff()); fab.classList.toggle('think', S.busy); w.classList.toggle('think', S.busy); }

  /* ---------- network ---------- */
  function call(body) {
    var ctl = ('AbortController' in window) ? new AbortController() : null, to = setTimeout(function () { if (ctl) ctl.abort(); }, 40000);
    return fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), redirect: 'follow', signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.json(); }, function () { var e = new Error('network'); e.code = 'network'; throw e; })
      .then(function (j) { clearTimeout(to); if (!j || j.ok === false) { var e = new Error((j && j.error) || 'error'); e.code = (j && j.code) || 'server_error'; throw e; } return j; }, function (e) { clearTimeout(to); if (!e.code) { e = new Error('network'); e.code = 'network'; } throw e; });
  }
  function errText(e) { var t = tx(); return { network: t.eNet, rate_limited: t.eRate, busy: t.eBusy, expired: t.eExp, disabled: t.eOff, maintenance: t.eOff }[e.code] || t.eGen; }
  function ask(q, o) { if (S.busy || state() !== 'on') return; send(q, o); }
  function sendFromBox() { var v = ta.value.trim(); if (!v || S.busy || state() !== 'on') return; ta.value = ''; ta.style.height = 'auto'; send(v); }
  function send(text, opts) {
    text = text.slice(0, 1000); var ep = S.epoch, t = tx();
    S.msgs.push({ role: 'user', text: text }); S.busy = true; S.tray = false; save(); renderAll();
    var hist = S.msgs.filter(function (m) { return !m.err; }).slice(-10).map(function (m) { return { role: m.role === 'user' ? 'user' : 'assistant', text: m.text }; });
    call({ action: 'chat', sessionId: S.sid, source: 'hub', lang: lang(), token: S.mode === 'user' ? token() : '', page: '#/' + pageLabel(), messages: hist, askPending: !!(opts && opts.askPending) }).then(function (r) {
      if (ep !== S.epoch) return;
      if (r.user) S.user = r.user;
      hdAv.classList.add('flash'); setTimeout(function () { hdAv.classList.remove('flash'); }, 900);
      S.msgs.push({ role: 'assistant', text: r.reply || '', card: r.escalated ? 'esc' : '', id: r.escalationId || '', q: text, qid: r.qid || '' }); S.busy = false; save(); renderAll();
    }).catch(function (e) {
      if (ep !== S.epoch) return;
      if (e.code === 'disabled' || e.code === 'maintenance') loadCfg(true);
      S.msgs.push({ role: 'assistant', text: errText(e), err: true, card: 'err', q: text }); S.busy = false; save(); renderAll();
    });
  }
  /* Server settings: shown or hidden by the Hub owner from the Assistant page. Unknown or old backend = hidden. */
  function readCfgCache() { try { return JSON.parse(store(CFG_KEY) || 'null'); } catch (e) { return null; } }
  function applyState() {
    host.style.display = state() === 'off' ? 'none' : '';
    if (state() === 'off' && S.open) { S.open = false; w.classList.remove('open'); }
    renderAll(); loadPending(false);
  }
  function loadCfg(force) {
    var key = tkey(), c = readCfgCache(), ep = S.epoch;
    if (c && c.k === key && c.cfg) { if (!CFGS) { CFGS = c.cfg; CFG_AT = c.at; applyState(); } if (!force && Date.now() - c.at < 300000) return; }
    if (cfgFlight === key) return; cfgFlight = key;
    call({ action: 'hello', token: S.mode === 'user' ? token() : '' }).then(function (r) {
      cfgFlight = '';
      CFGS = r.config || { state: 'off' }; CFG_AT = Date.now(); store(CFG_KEY, JSON.stringify({ k: key, at: CFG_AT, cfg: CFGS }));
      if (r.user && S.mode === 'user' && ep === S.epoch) { S.user = r.user; save(); }
      applyState();
    }).catch(function () { cfgFlight = ''; if (!CFGS) { CFGS = { state: 'off' }; applyState(); } });
  }
  var cfgFlight = '';
  function hello() { if (S.mode !== 'user' || S.user || S.helloFor === S.tk) return; S.helloFor = S.tk; loadCfg(true); }

  /* ---------- open / close / greeting ---------- */
  var bubTimer = 0;
  function hideBubble() { bub.hidden = true; clearTimeout(bubTimer); }
  function open() { S.open = true; w.classList.add('open'); hideBubble(); hdAv.classList.add('flash', 'wink'); setTimeout(function () { hdAv.classList.remove('flash', 'wink'); }, 900); store('hubbot.opened', '1'); badge.hidden = true; hello(); loadPending(false); pendBadge(); if (!CFGS || Date.now() - CFG_AT > 120000) loadCfg(true); renderAll(); setTimeout(function () { ta.focus(); }, 30); }
  function close() { S.open = false; w.classList.remove('open'); pendBadge(); try { fab.focus(); } catch (e) { } }
  function maybeGreet() {
    if (store('hubbot.greeted') || S.open) return;
    setTimeout(function () { if (store('hubbot.greeted') || S.open || state() !== 'on') return; store('hubbot.greeted', '1'); bub.hidden = false; labels(); bubTimer = setTimeout(hideBubble, 11000); }, 3500);
  }

  /* ---------- eyes follow the cursor ---------- */
  function eyes() {
    if (!FINE || REDUCED) return; var raf = 0, px = 0, py = 0;
    document.addEventListener('pointermove', function (e) { px = e.clientX; py = e.clientY; if (raf) return; raf = requestAnimationFrame(function () { raf = 0; var pls = root.querySelectorAll('.pl'); Array.prototype.forEach.call(pls, function (pl) { var svg = pl.ownerSVGElement, r = svg.getBoundingClientRect(); if (!r.width) return; var dx = px - (r.left + r.width / 2), dy = py - (r.top + r.height / 2), d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 220); pl.style.transform = 'translate(' + (dx / d * 3.4 * k).toFixed(2) + 'px,' + (dy / d * 2.8 * k).toFixed(2) + 'px)'; }); }); }, { passive: true });
  }

  /* ---------- login state, language and theme ---------- */
  function sync() {
    var m = authed() ? 'user' : 'guest', k = m === 'user' ? token().slice(-10) : 'guest';
    if (m !== S.mode || (m === 'user' && S.tk && k !== S.tk)) { S.mode = m; S.user = null; S.helloFor = ''; fresh(true); S.tk = k; store(STORE, null); store(CFG_KEY, null); store(PEND_KEY, null); S.pend = null; CFGS = null; applyState(); loadCfg(true); if (S.open) hello(); }
    else labels();
    if (m === 'guest' && S.msgs.length === 0 && !S.open) { /* keep greeting for the login page */ }
  }
  var lastLang = lang();
  function onChange() { if (lang() !== lastLang) { lastLang = lang(); renderAll(); } sync(); }

  /* ---------- start ---------- */
  function start() {
    host.style.display = 'none'; document.body.appendChild(host); build(); load(); renderAll(); loadCfg(false); maybeGreet(); eyes();
    var th = throttle(onChange, 300);
    new MutationObserver(th).observe(document.documentElement, { attributes: true, attributeFilter: ['lang', 'dir'] });
    new MutationObserver(th).observe(document.body, { childList: true, subtree: true });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && S.open) close(); });
    window.addEventListener('storage', th); window.addEventListener('hashchange', function () { /* page label is read at send time */ });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();

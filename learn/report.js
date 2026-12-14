/* PS Training HUB: Programs Report engine.
 * One slide model, two renderers: HTML (preview and PDF print) and PowerPoint (pptxgenjs).
 * Layout is written once against a small canvas API in inches (13.333 x 7.5), so both outputs match.
 * Data comes from the same calls the platform pages use; nothing here talks to the server. */
(function () {
  'use strict';
  var W = 13.333, H = 7.5, MX = 0.6, A = window.PSR_ASSETS || {};
  var COL = { NAVY: '061C33', CARD: '12385C', BRAND: '004870', TEAL: '007888', CYAN: '22A7D0', GOLD: 'F2A900', INK: '0B2540', MUTE: '5B6B80', LINE: 'D9E2EC', SOFT: 'E3EAF1', PALE: 'C9D6E3', DIM: '8FA6BD', TINT: 'E6F1F7' };
  var PROG = { eLearning: { color: COL.CYAN, dark: '4FC3E8', en: 'eLearning', ar: 'التعلم الإلكتروني', aud: { en: 'Teachers', ar: 'المعلمون' }, line: { en: 'Self-paced courses for teachers', ar: 'دورات ذاتية التعلم للمعلمين' } },
    Accreditation: { color: COL.BRAND, dark: '4FA3D1', en: 'Accreditation', ar: 'الاعتماد', aud: { en: 'Educators', ar: 'المعلمون والإداريون' }, line: { en: 'Professional accreditation for teachers, admins and school leaders', ar: 'اعتماد مهني للمعلمين والإداريين وقادة المدارس' } },
    Enrichment: { color: COL.GOLD, dark: COL.GOLD, en: 'Enrichment', ar: 'الإثراء', aud: { en: 'Students', ar: 'الطلاب' }, line: { en: 'Skills and enrichment courses for students', ar: 'دورات مهارات وإثراء للطلاب' } } };
  var ORDER = ['eLearning', 'Accreditation', 'Enrichment'];
  var ST = [['certified', '2E8B6A', { en: 'Certified', ar: 'حاصلون على شهادة' }], ['passed', '5FB89A', { en: 'Passed, no certificate', ar: 'اجتازوا دون شهادة' }], ['in_progress', '5B8DB8', { en: 'In progress', ar: 'قيد التقدم' }], ['not_started', 'B8C6D6', { en: 'Not started', ar: 'لم يبدأوا' }], ['inactive', 'D9822B', { en: 'Inactive 6+ months', ar: 'غير نشطين لأكثر من 6 أشهر' }]];
  var MON = { en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], ar: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'] };
  function n0(v) { return Math.round(Number(v) || 0).toLocaleString('en-US'); }
  function pc(a, b) { return b ? Math.round(a / b * 100) : 0; }
  function isAr(s) { return /[؀-ۿ]/.test(String(s)); }
  function mlabel(ym, lang) { var m = Number(String(ym).slice(5, 7)); return (MON[lang] || MON.en)[m - 1] || ym; }
  function ymList(from, to) { var out = [], y = Number(from.slice(0, 4)), m = Number(from.slice(5, 7)), ty = Number(to.slice(0, 4)), tm = Number(to.slice(5, 7)); while (y < ty || (y === ty && m <= tm)) { out.push(y + '-' + (m < 10 ? '0' : '') + m); m++; if (m > 12) { m = 1; y++; } if (out.length > 60) break; } return out; }

  /* ------------------------------------------------------------------ canvas wrapper (RTL mirroring, language) */
  function Canvas(back, lang) {
    var rtl = lang === 'ar', c = { lang: lang, rtl: rtl, W: W, H: H };
    function mx(x, w) { return rtl ? W - x - w : x; }
    function al(a) { return rtl ? (a === 'right' ? 'left' : a === 'center' ? 'center' : 'right') : (a || 'left'); }
    c.t = function (p) { if (p == null) return ''; if (typeof p === 'string') return p; return lang === 'ar' ? (p.ar != null ? p.ar : p.en) : p.en; };
    c.bg = function (color) { back.bg(color); };
    c.rect = function (x, y, w, h, o) { back.rect(mx(x, w), y, w, h, o || {}); };
    c.oval = function (x, y, w, h, o) { back.oval(mx(x, w), y, w, h, o || {}); };
    c.image = function (data, x, y, w, h, o) { back.image(data, mx(x, w), y, w, h, o || {}); };
    c.text = function (txt, x, y, w, h, o) { o = Object.assign({}, o || {}); var plain = typeof txt === 'string' ? txt : (txt || []).map(function (r) { return r.text; }).join(''); var ar = isAr(plain); o.align = al(o.align); o.rtl = rtl || ar; if (ar && !rtl && !o._ltr) o.align = o.align === 'left' ? 'left' : o.align; back.text(txt, mx(x, w), y, w, h, o); };
    c.bars = function (x, y, w, h, o) { o = Object.assign({}, o); if (rtl) { o.labels = o.labels.slice().reverse(); o.values = o.values.slice().reverse(); } back.bars(mx(x, w), y, w, h, o); };
    c.donut = function (x, y, w, h, o) { back.donut(mx(x, w), y, w, h, o); };
    c.table = function (x, y, w, o) { o = Object.assign({}, o); if (rtl) { o.cols = o.cols.slice().reverse().map(function (k) { return Object.assign({}, k, { align: al(k.align) }); }); o.head = o.head.slice().reverse(); o.rows = o.rows.map(function (r) { return r.slice().reverse(); }); } back.table(mx(x, w), y, w, o); };
    return c;
  }

  /* ------------------------------------------------------------------ HTML backend */
  function HtmlBack(root) {
    var b = {}; function inch(v) { return v + 'in'; }
    function box(x, y, w, h, extra) { var d = document.createElement('div'); d.style.cssText = 'position:absolute;left:' + inch(x) + ';top:' + inch(y) + ';width:' + inch(w) + ';height:' + inch(h) + ';box-sizing:border-box;' + (extra || ''); root.appendChild(d); return d; }
    function rgba(hex, tr) { var r = parseInt(hex.slice(0, 2), 16), g = parseInt(hex.slice(2, 4), 16), bl = parseInt(hex.slice(4, 6), 16); return 'rgba(' + r + ',' + g + ',' + bl + ',' + (1 - (tr || 0) / 100) + ')'; }
    b.bg = function (color) { root.style.background = '#' + color; };
    function shape(x, y, w, h, o, round) {
      var st = '', f = o.fill ? 'background:' + rgba(o.fill, o.transparency) + ';' : '';
      if (o.line) st += 'border:' + (o.lineW || 0.75) + 'pt solid #' + o.line + ';';
      if (o.shadow) st += 'box-shadow:0 2px 8px rgba(11,37,64,.10);';
      st += round ? 'border-radius:50%;' : (o.radius ? 'border-radius:' + inch(Math.min(o.radius, h / 2)) + ';' : '');
      box(x, y, w, h, f + st);
    }
    b.rect = function (x, y, w, h, o) { shape(x, y, w, h, o, false); };
    b.oval = function (x, y, w, h, o) { shape(x, y, w, h, o, true); };
    b.image = function (data, x, y, w, h) { var i = document.createElement('img'); i.src = data; i.alt = ''; i.style.cssText = 'position:absolute;left:' + inch(x) + ';top:' + inch(y) + ';width:' + inch(w) + ';height:' + inch(h); root.appendChild(i); };
    b.text = function (txt, x, y, w, h, o) {
      var jc = o.valign === 'middle' ? 'center' : o.valign === 'bottom' ? 'flex-end' : 'flex-start';
      var d = box(x, y, w, h, 'display:flex;flex-direction:column;justify-content:' + jc + ';' + (o.fill ? 'background:#' + o.fill + ';' : ''));
      var inn = document.createElement('div'); inn.style.cssText = 'width:100%;text-align:' + (o.align || 'left') + ';font-size:' + (o.size || 12) + 'pt;line-height:1.18;color:#' + (o.color || COL.INK) + ';font-weight:' + (o.bold ? 700 : 400) + ';font-family:' + (o.font ? o.font + ',' : '') + "Calibri,Carlito,'Segoe UI',Arial,sans-serif;direction:" + (o.rtl ? 'rtl' : 'ltr') + ';';
      var runs = typeof txt === 'string' ? [{ text: txt, options: {} }] : txt;
      runs.forEach(function (r) { var s = document.createElement('span'), ro = r.options || {}; s.textContent = r.text; s.style.cssText = (ro.bold ? 'font-weight:700;' : '') + (ro.color ? 'color:#' + ro.color + ';' : '') + (ro.size ? 'font-size:' + ro.size + 'pt;' : ''); inn.appendChild(s); if (ro.breakLine) inn.appendChild(document.createElement('br')); });
      d.appendChild(inn);
    };
    function svgBox(x, y, w, h) { var d = box(x, y, w, h, ''); var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 ' + w * 100 + ' ' + h * 100); s.setAttribute('width', '100%'); s.setAttribute('height', '100%'); s.style.overflow = 'visible'; d.appendChild(s); return s; }
    function el(p, tag, a, txt) { var e = document.createElementNS('http://www.w3.org/2000/svg', tag); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); if (txt != null) e.textContent = txt; p.appendChild(e); return e; }
    b.bars = function (x, y, w, h, o) {
      var s = svgBox(x, y, w, h), W2 = w * 100, H2 = h * 100, top = o.title ? 38 : 10, left = 52, bot = 34, pw = W2 - left - 10, ph = H2 - top - bot, max = Math.max.apply(null, o.values.concat([1]));
      var step = niceStep(max / 4), nmax = Math.ceil(max / step) * step || 1;
      if (o.title) el(s, 'text', { x: W2 / 2, y: 18, 'text-anchor': 'middle', 'font-size': 19, fill: '#' + COL.INK, 'font-family': 'Calibri,Carlito,Arial,sans-serif' }, o.title);
      for (var v = 0; v <= nmax + 0.0001; v += step) { var yy = top + ph - v / nmax * ph; el(s, 'line', { x1: left, x2: left + pw, y1: yy, y2: yy, stroke: '#' + COL.SOFT, 'stroke-width': 1 }); el(s, 'text', { x: left - 8, y: yy + 5, 'text-anchor': 'end', 'font-size': 15, fill: '#' + COL.MUTE, 'font-family': 'Calibri,Carlito,Arial,sans-serif' }, n0(v)); }
      var k = o.values.length, bw = pw / k, bwid = bw * 0.62;
      o.values.forEach(function (val, i) { var bh = val / nmax * ph, bx = left + i * bw + (bw - bwid) / 2; if (bh > 0) el(s, 'rect', { x: bx, y: top + ph - bh, width: bwid, height: bh, fill: '#' + o.color, rx: 3 }); el(s, 'text', { x: bx + bwid / 2, y: top + ph - bh - 7, 'text-anchor': 'middle', 'font-size': 16, fill: '#' + COL.INK, 'font-family': 'Calibri,Carlito,Arial,sans-serif' }, n0(val)); el(s, 'text', { x: bx + bwid / 2, y: H2 - 10, 'text-anchor': 'middle', 'font-size': 16, fill: '#' + COL.MUTE, 'font-family': 'Calibri,Carlito,Arial,sans-serif' }, o.labels[i]); });
    };
    function niceStep(r) { if (r <= 0) return 1; var p = Math.pow(10, Math.floor(Math.log10(r))), f = r / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; }
    b.donut = function (x, y, w, h, o) {
      var s = svgBox(x, y, w, h), d = Math.min(w, h) * 100, cx = w * 50, cy = h * 50, hole = (o.hole || 66) / 100, t = d / 2 * (1 - hole), r = d / 2 - t / 2, C = 2 * Math.PI * r, tot = o.values.reduce(function (a, v) { return a + v; }, 0) || 1, acc = 0;
      el(s, 'circle', { cx: cx, cy: cy, r: r, fill: 'none', stroke: '#' + COL.SOFT, 'stroke-width': t });
      o.values.forEach(function (v, i) { if (v <= 0) return; var len = v / tot * C, g = o.values.length > 1 && len > 3 ? 1.5 : 0; el(s, 'circle', { cx: cx, cy: cy, r: r, fill: 'none', stroke: '#' + o.colors[i], 'stroke-width': t, 'stroke-dasharray': Math.max(len - g, 0.1) + ' ' + C, 'stroke-dashoffset': -acc, transform: 'rotate(-90 ' + cx + ' ' + cy + ')' }); acc += len; });
    };
    b.table = function (x, y, w, o) {
      var d = box(x, y, w, 0.1, ''); d.style.height = 'auto'; var tb = document.createElement('table'); tb.style.cssText = 'width:100%;border-collapse:collapse;table-layout:fixed;font-family:Calibri,Carlito,Arial,sans-serif;';
      var cg = document.createElement('colgroup'); o.cols.forEach(function (c) { var e = document.createElement('col'); e.style.width = inch(c.w); cg.appendChild(e); }); tb.appendChild(cg);
      function row(cells, head, last) { var tr = document.createElement('tr'); tr.style.height = inch(o.rowH || 0.5); cells.forEach(function (c, i) { var td = document.createElement(head ? 'th' : 'td'); var col = o.cols[i] || {}; td.textContent = c; td.style.cssText = 'padding:0 ' + inch(0.1) + ';border:0.75pt solid #' + COL.LINE + ';text-align:' + (col.align || 'left') + ';font-size:' + (o.size || 12) + 'pt;font-weight:' + (head || (last && o.totalRow) || i === 0 ? 700 : 400) + ';color:#' + (head ? 'FFFFFF' : COL.INK) + ';background:#' + (head ? COL.BRAND : (last && o.totalRow) ? COL.TINT : 'FFFFFF') + ';overflow:hidden;white-space:nowrap;text-overflow:ellipsis;direction:' + (isAr(c) ? 'rtl' : 'ltr') + ';'; tr.appendChild(td); }); tb.appendChild(tr); }
      row(o.head, true); o.rows.forEach(function (r, i) { row(r, false, i === o.rows.length - 1); }); d.appendChild(tb);
    };
    return b;
  }

  /* ------------------------------------------------------------------ PowerPoint backend */
  function PptxBack(pres, slide) {
    var b = {}; var S = pres.shapes;
    function tr(v) { return v == null ? 0 : v; }
    b.bg = function (color) { slide.background = { color: color }; };
    function shape(kind, x, y, w, h, o) { var p = { x: x, y: y, w: w, h: h, fill: o.fill ? { color: o.fill, transparency: tr(o.transparency) } : { type: 'none' }, line: o.line ? { color: o.line, width: o.lineW || 0.75 } : { color: o.fill || 'FFFFFF', transparency: 100 } }; if (o.radius && kind !== 'oval') p.rectRadius = Math.min(o.radius, h / 2); if (o.shadow) p.shadow = { type: 'outer', color: '0B2540', opacity: 0.10, blur: 8, offset: 2, angle: 90 }; slide.addShape(kind === 'oval' ? S.OVAL : (o.radius ? S.ROUNDED_RECTANGLE : S.RECTANGLE), p); }
    b.rect = function (x, y, w, h, o) { shape('r', x, y, w, h, o); };
    b.oval = function (x, y, w, h, o) { shape('oval', x, y, w, h, o); };
    b.image = function (data, x, y, w, h) { slide.addImage({ data: data.replace(/^data:/, ''), x: x, y: y, w: w, h: h }); };
    b.text = function (txt, x, y, w, h, o) {
      var runs = typeof txt === 'string' ? txt : txt.map(function (r) { var ro = r.options || {}; return { text: r.text, options: { bold: !!ro.bold, color: ro.color, fontSize: ro.size, breakLine: !!ro.breakLine } }; });
      var ar = (typeof txt === 'string' ? isAr(txt) : txt.some(function (r) { return isAr(r.text); }));
      slide.addText(runs, { x: x, y: y, w: w, h: h, margin: 0, fontSize: o.size || 12, bold: !!o.bold, color: o.color || COL.INK, align: o.align || 'left', valign: o.valign || 'top', fontFace: ar ? 'Arial' : (o.font || 'Calibri'), fill: o.fill ? { color: o.fill } : undefined, rtlMode: !!(o.rtl && ar), fit: 'none', lineSpacingMultiple: 0.98 });
    };
    b.bars = function (x, y, w, h, o) {
      slide.addChart(pres.charts.BAR, [{ name: o.name || 'Enrollments', labels: o.labels, values: o.values }], { x: x, y: y, w: w, h: h, barDir: 'col', barGrouping: 'clustered', chartColors: [o.color], showLegend: false, barGapWidthPct: 45, showValue: true, dataLabelColor: COL.INK, dataLabelFontSize: 12, dataLabelFontFace: 'Calibri', dataLabelPosition: 'outEnd', valAxisLabelFormatCode: '#,##0',
        catAxisLabelColor: COL.MUTE, catAxisLabelFontSize: 12, catAxisLabelFontFace: 'Calibri', valAxisLabelColor: COL.MUTE, valAxisLabelFontSize: 12, valAxisLabelFontFace: 'Calibri', valGridLine: { color: COL.SOFT, size: 0.75 }, catGridLine: { style: 'none' }, showTitle: !!o.title, title: o.title || '', titleFontSize: 14, titleColor: COL.INK, titleFontFace: 'Calibri' });
    };
    b.donut = function (x, y, w, h, o) {
      slide.addChart(pres.charts.DOUGHNUT, [{ name: 'Status', labels: o.values.map(function (v, i) { return 'S' + i; }), values: o.values }], { x: x, y: y, w: w, h: h, holeSize: o.hole || 66, chartColors: o.colors, showLegend: false, showPercent: false, showValue: false, showLabel: false, dataBorder: { pt: 2, color: 'FFFFFF' } });
    };
    b.table = function (x, y, w, o) {
      var hd = function (t, i) { return { text: t, options: { bold: true, color: 'FFFFFF', fill: { color: COL.BRAND }, align: o.cols[i].align || 'left', fontSize: o.size || 12, fontFace: isAr(t) ? 'Arial' : 'Calibri', rtlMode: isAr(t) } }; };
      var rows = [o.head.map(hd)].concat(o.rows.map(function (r, ri) { var last = ri === o.rows.length - 1 && o.totalRow; return r.map(function (c, i) { return { text: String(c), options: { align: o.cols[i].align || 'left', color: COL.INK, bold: i === 0 || last, fontSize: o.size || 12, fill: { color: last ? COL.TINT : 'FFFFFF' }, fontFace: isAr(c) ? 'Arial' : 'Calibri', rtlMode: isAr(c) } }; }); }));
      slide.addTable(rows, { x: x, y: y, w: w, colW: o.cols.map(function (c) { return c.w; }), rowH: o.rowH || 0.5, border: { type: 'solid', pt: 0.75, color: COL.LINE }, valign: 'middle', fontFace: 'Calibri', margin: [0, 0.1, 0, 0.1] });
    };
    return b;
  }

  /* ------------------------------------------------------------------ data to model */
  function sumSt(rows) { var s = { certified: 0, passed: 0, in_progress: 0, inactive: 0, not_started: 0 }; rows.forEach(function (r) { ST.forEach(function (k) { s[k[0]] += Number(r[k[0]]) || 0; }); }); s.n = s.certified + s.passed + s.in_progress + s.inactive + s.not_started; s.done = s.certified + s.passed; return s; }
  function prepare(D, o) {
    var P = {}, lang = o.lang;
    var months = ymList(o.from, o.to);
    o.programs.forEach(function (k) {
      var src = (D.platforms[k] || {}), rows = (src.rows || []).filter(function (r) { return r.ym >= o.from && r.ym <= o.to && (!o.gids || o.gids[r.gid]); });
      var st = sumSt(rows), by = {}; rows.forEach(function (r) { by[r.ym] = (by[r.ym] || 0) + sumSt([r]).n; });
      var mv = months.map(function (m) { return by[m] || 0; }), peak = 0; mv.forEach(function (v, i) { if (v > mv[peak]) peak = i; });
      var roles = {}; rows.forEach(function (r) { (roles[r.role] = roles[r.role] || []).push(r); });
      var rl = Object.keys(roles).map(function (k2) { var s = sumSt(roles[k2]); s.role = k2; return s; }).sort(function (a, b) { return b.n - a.n; });
      var gs = {}; rows.forEach(function (r) { gs[r.gid] = (gs[r.gid] || 0) + sumSt([r]).n; });
      P[k] = { k: k, st: st, months: months, mv: mv, peak: peak, roles: rl, groups: gs, target: Number((o.targets || {})[k]) || 0, base: (o.base || {})[k] || null };
    });
    return P;
  }
  function T(en, ar) { return { en: en, ar: ar }; }
  function iso(s) { return '\u2068' + s + '\u2069'; } // keeps English names and dates in place inside Arabic text
  function build(D, o) {
    var P = prepare(D, o), progs = o.programs.filter(function (k) { return P[k] && P[k].st.n > 0; }), slides = [], tot = { n: 0, done: 0, inprog: 0, quiet: 0 };
    progs.forEach(function (k) { var s = P[k].st; tot.n += s.n; tot.done += s.done; tot.inprog += s.in_progress; tot.quiet += s.inactive + s.not_started; });
    var client = o.client || 'Portfolio', cl = iso(client), ayl = o.ay === 'All' ? 'All years' : 'Academic Year ' + o.ay, ayAr = o.ay === 'All' ? 'كل الأعوام' : 'العام الدراسي ' + iso(o.ay);
    var periodEn = mlabel(o.from, 'en') + ' ' + o.from.slice(0, 4) + ' to ' + mlabel(o.to, 'en') + ' ' + o.to.slice(0, 4), periodAr = mlabel(o.from, 'ar') + ' ' + o.from.slice(0, 4) + ' إلى ' + mlabel(o.to, 'ar') + ' ' + o.to.slice(0, 4);
    var certs = D.certs, hasT = progs.some(function (k) { return P[k].target > 0; });
    var pn = function (k) { return T(PROG[k].en, PROG[k].ar); };

    function frame(c, titlePair, no, dark) { // footer, logo, page number, and title
      if (dark) return;
      c.bg('FFFFFF');
      c.image(A.logoColor, MX, 6.95, 1.2, 1.2 * 202 / 800);
      c.text(c.t(T('Programs Report  |  ' + client + '  |  ' + ayl, 'تقرير البرامج  |  ' + cl + '  |  ' + ayAr)), 2.1, 6.98, 8, 0.3, { size: 10, color: COL.MUTE, valign: 'middle' });
      c.text(String(no), W - 1.1, 6.98, 0.5, 0.3, { size: 10, color: COL.MUTE, align: 'right', valign: 'middle' });
      c.text(c.t(titlePair), MX, 0.38, W - 2 * MX, 0.95, { size: 28, bold: true, color: COL.INK, valign: 'top' });
      if (c.lang === 'both') c.text(titlePair.ar || '', MX, 1.33, W - 2 * MX, 0.34, { size: 14, color: COL.MUTE, valign: 'top' });
    }
    function darkFrame(c, no) { c.bg(COL.NAVY); c.oval(8.6, -1.6, 7.6, 7.6, { fill: COL.CARD, transparency: 35 }); c.oval(10.4, 2.9, 4.4, 4.4, { fill: COL.BRAND, transparency: 45 }); c.image(A.logoWhite, MX, 0.5, 2.2, 2.2 * 202 / 800); c.text(c.t(T('Classera  |  Partner Success', 'كلاسيرا  |  نجاح الشركاء')), MX, 7.0, 7, 0.3, { size: 10, color: COL.DIM }); c.text(String(no), W - 1.1, 7.0, 0.5, 0.3, { size: 10, color: COL.DIM, align: 'right' }); }
    function card(c, x, y, w, h) { c.rect(x, y, w, h, { fill: 'FFFFFF', line: COL.LINE, radius: 0.12, shadow: true }); }
    function badge(c, img, x, y, d, fill) { c.oval(x, y, d, d, { fill: fill }); c.image(img, x + d * 0.27, y + d * 0.27, d * 0.46, d * 0.46); }
    function subAr(c, pair, x, y, w, size, color, align) { if (c.lang === 'both' && pair.ar) c.text(pair.ar, x, y, w, 0.4, { size: size, color: color, align: align }); }

    // 1 cover
    slides.push({ id: 'cover', name: T('Cover', 'الغلاف'), draw: function (c, no) { darkFrame(c, no);
      c.text(c.t(T('Programs Report', 'تقرير البرامج')), MX, 2.3, 8.2, 1.0, { size: 48, bold: true, color: 'FFFFFF' });
      if (c.lang === 'both') c.text('تقرير البرامج', MX, 3.3, 8.2, 0.6, { size: 24, color: COL.CYAN });
      c.text(client, MX, 4.25, 8.2, 0.55, { size: 26, bold: true, color: COL.GOLD, valign: 'middle' });
      c.text(progs.map(function (k) { return c.lang === 'ar' ? PROG[k].ar : PROG[k].en; }).join('  |  '), MX, 4.85, 8.2, 0.4, { size: 16, color: COL.PALE });
      c.text(c.t(T(ayl + '  |  ' + periodEn, ayAr + '  |  ' + periodAr)), MX, 5.3, 8.2, 0.4, { size: 14, color: COL.DIM });
      c.text(c.t(T('Data as of ' + (D.asOf || ''), 'البيانات حتى ' + iso(D.asOf || ''))), MX, 5.7, 8.2, 0.35, { size: 12, color: COL.DIM });
      if (D.sample) c.text(c.t(T('SAMPLE DATA FOR DESIGN REVIEW', 'بيانات تجريبية للمراجعة')), MX, 6.3, 3.6, 0.36, { size: 11, bold: true, color: COL.NAVY, fill: COL.GOLD, align: 'center', valign: 'middle' }); } });

    // 2 summary
    var big = progs.slice().sort(function (a, b) { return P[b].st.n - P[a].st.n; })[0], rate = function (k) { return pc(P[k].st.done, P[k].st.n); };
    var best = progs.slice().sort(function (a, b) { return rate(b) - rate(a); })[0];
    var finds = [];
    if (progs.length > 1) { finds.push([T(PROG[big].en + ' is the largest program.', PROG[big].ar + ' هو أكبر البرامج.'), T(n0(P[big].st.n) + ' enrollments, ' + pc(P[big].st.n, tot.n) + '% of the total.', n0(P[big].st.n) + ' تسجيل، أي ' + pc(P[big].st.n, tot.n) + '% من الإجمالي.')]); finds.push([T(PROG[best].en + ' has the highest completion rate.', PROG[best].ar + ' لديه أعلى نسبة إكمال.'), T(rate(best) + '% of its enrollments are certified or passed.', rate(best) + '% من تسجيلاته حاصلة على شهادة أو اجتازت.')]); }
    else finds.push([T(PROG[big].en + ': ' + rate(big) + '% completion.', PROG[big].ar + ': نسبة الإكمال ' + rate(big) + '%.'), T(n0(P[big].st.done) + ' of ' + n0(P[big].st.n) + ' enrollments are certified or passed.', n0(P[big].st.done) + ' من ' + n0(P[big].st.n) + ' تسجيل حاصلة على شهادة أو اجتازت.')]);
    finds.push([T(n0(tot.quiet) + ' enrollments are quiet.', n0(tot.quiet) + ' تسجيل غير نشط.'), T('They are not started or inactive for 6+ months: ' + pc(tot.quiet, tot.n) + '% of all enrollments.', 'لم يبدأوا أو غير نشطين لأكثر من 6 أشهر: ' + pc(tot.quiet, tot.n) + '% من كل التسجيلات.')]);
    slides.push({ id: 'summary', name: T('Executive summary', 'الملخص التنفيذي'), draw: function (c, no) {
      frame(c, T(client + ' recorded ' + n0(tot.n) + ' enrollments, and ' + pc(tot.done, tot.n) + '% have completed', 'سجلت ' + cl + ' ' + n0(tot.n) + ' تسجيل، وأكمل ' + pc(tot.done, tot.n) + '% منها'), no);
      var vc = certs ? certs.valid : null, tiles = [[n0(tot.n), T('Enrollments', 'التسجيلات'), T('across ' + progs.length + ' program' + (progs.length > 1 ? 's' : ''), 'في ' + progs.length + ' برامج'), A.i_users, COL.BRAND], [n0(tot.done), T('Completed', 'مكتمل'), T(pc(tot.done, tot.n) + '% of enrollments', pc(tot.done, tot.n) + '% من التسجيلات'), A.i_check, '2E8B6A'], [n0(tot.inprog), T('In progress', 'قيد التقدم'), T(pc(tot.inprog, tot.n) + '% of enrollments', pc(tot.inprog, tot.n) + '% من التسجيلات'), A.i_clock, '5B8DB8'],
        vc != null ? [n0(vc), T('Valid certificates', 'شهادات سارية'), T(pc(vc, certs.total) + '% of certificates held', pc(vc, certs.total) + '% من الشهادات'), A.i_cert, COL.TEAL] : [n0(tot.quiet), T('Quiet enrollments', 'تسجيلات غير نشطة'), T('Not started or inactive', 'لم يبدأ أو غير نشط'), A.i_clock, 'D9822B']];
      var tw = 2.85, tg = 0.23, ty = 1.85; tiles.forEach(function (t, i) { var x = MX + i * (tw + tg); card(c, x, ty, tw, 1.95); badge(c, t[3], x + 0.25, ty + 0.25, 0.55, t[4]); c.text(t[0], x + 0.25, ty + 0.85, tw - 0.5, 0.6, { size: 36, bold: true, color: COL.INK }); c.text(c.t(t[1]), x + 0.25, ty + 1.42, tw - 0.5, 0.28, { size: 14, bold: true, color: COL.INK }); c.text(c.t(t[2]), x + 0.25, ty + 1.68, tw - 0.5, 0.24, { size: 11, color: COL.MUTE }); });
      c.text(c.t(T('What it means', 'ماذا يعني ذلك')), MX, 4.1, 6, 0.35, { size: 18, bold: true, color: COL.INK });
      finds.forEach(function (f, i) { var y = 4.62 + i * 0.74; c.oval(MX, y + 0.04, 0.4, 0.4, { fill: COL.BRAND }); c.text(String(i + 1), MX, y + 0.04, 0.4, 0.4, { size: 14, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle' }); c.text([{ text: c.t(f[0]) + ' ', options: { bold: true, color: COL.INK } }, { text: c.t(f[1]), options: { color: COL.MUTE } }], MX + 0.6, y, W - 2 * MX - 0.6, 0.5, { size: 15, valign: 'middle' }); }); } });

    // scorecard (only with targets)
    if (hasT) slides.push({ id: 'score', name: T('Targets', 'المستهدفات'), draw: function (c, no) {
      var tp = progs.filter(function (k) { return P[k].target > 0; }); frame(c, T('Enrollments against target by program', 'التسجيلات مقابل المستهدف لكل برنامج'), no);
      tp.forEach(function (k, i) { var r = P[k], x = MX + i * 4.1, w = 3.9, p = pc(r.st.n, r.target); card(c, x, 1.85, w, 4.6); c.oval(x + 0.3, 2.1, 0.28, 0.28, { fill: PROG[k].color }); c.text(c.t(pn(k)), x + 0.7, 2.05, w - 1, 0.4, { size: 20, bold: true, color: COL.INK }); c.text(c.t(PROG[k].aud), x + 0.7, 2.43, w - 1, 0.3, { size: 13, color: COL.MUTE });
        c.donut(x + 0.65, 2.8, 2.6, 2.6, { values: [Math.min(r.st.n, r.target), Math.max(r.target - r.st.n, 0)], colors: [PROG[k].color, COL.SOFT], hole: 72 }); c.text(p + '%', x + 0.65, 3.75, 2.6, 0.7, { size: 34, bold: true, color: COL.INK, align: 'center', valign: 'middle' });
        c.text(c.t(T(n0(r.st.n) + ' of ' + n0(r.target) + ' enrollment target', n0(r.st.n) + ' من ' + n0(r.target) + ' مستهدف التسجيل')), x + 0.3, 5.55, w - 0.6, 0.35, { size: 13, color: COL.MUTE, align: 'center' }); c.text(c.t(r.target > r.st.n ? T(n0(r.target - r.st.n) + ' to go', 'المتبقي ' + n0(r.target - r.st.n)) : T('Target reached', 'تحقق المستهدف')), x + 0.3, 5.92, w - 0.6, 0.35, { size: 15, bold: true, color: COL.INK, align: 'center' }); }); } });

    // program sections
    progs.forEach(function (k, idx) {
      var r = P[k], pr = PROG[k], s = r.st, dk = pr.dark, ptitle = pn(k), rt = pc(s.done, s.n);
      slides.push({ id: 'div-' + k, name: T(pr.en + ': divider', pr.ar + ': فاصل'), section: k, draw: function (c, no) { darkFrame(c, no);
        c.rect(MX, 2.55, 1.0, 0.1, { fill: dk }); c.text(c.t(T('Program ' + (idx + 1) + ' of ' + progs.length, 'البرنامج ' + (idx + 1) + ' من ' + progs.length)), MX, 2.8, 6, 0.35, { size: 14, color: COL.DIM });
        c.text(c.t(ptitle), MX, 3.15, 8, 1.0, { size: 54, bold: true, color: 'FFFFFF', valign: 'middle' }); if (c.lang === 'both') c.text(pr.ar, MX, 4.05, 8, 0.5, { size: 22, color: COL.CYAN });
        c.text(c.t(pr.line), MX, c.lang === 'both' ? 4.6 : 4.2, 7.6, 0.5, { size: 18, color: COL.PALE });
        if (r.base && r.base.n > 0) c.text(c.t(T('Based on ' + n0(r.base.n) + ' ' + r.base.en + ' in these schools (Client data)', 'بناء على ' + n0(r.base.n) + ' ' + r.base.ar + ' في هذه المدارس (بيانات العملاء)')), MX, c.lang === 'both' ? 4.95 : 4.65, 9, 0.35, { size: 13, color: COL.DIM });
        var st3 = r.target > 0 ? [[n0(s.n), T('Enrolled', 'المسجلون')], [n0(r.target), T('Target', 'المستهدف')], [pc(s.n, r.target) + '%', T('Achieved', 'المتحقق')]] : [[n0(s.n), T('Enrolled', 'المسجلون')], [n0(s.done), T('Completed', 'المكتملون')], [rt + '%', T('Completion rate', 'نسبة الإكمال')]];
        st3.forEach(function (a, i) { c.text(a[0], MX + i * 2.5, 5.3, 2.3, 0.6, { size: 32, bold: true, color: dk }); c.text(c.t(a[1]), MX + i * 2.5, 5.9, 2.3, 0.3, { size: 13, color: COL.PALE }); }); } });
      var peakM = mlabel(r.months[r.peak], 'en'), peakMa = mlabel(r.months[r.peak], 'ar');
      slides.push({ id: 'mon-' + k, name: T(pr.en + ': enrollments by month', pr.ar + ': التسجيلات شهريا'), section: k, draw: function (c, no) {
        frame(c, r.target > 0 ? T(pr.en + ' reached ' + pc(s.n, r.target) + '% of its target, peaking in ' + peakM, pr.ar + ' حقق ' + pc(s.n, r.target) + '% من المستهدف، وبلغ ذروته في ' + peakMa) : T(pr.en + ' recorded ' + n0(s.n) + ' enrollments, peaking in ' + peakM, pr.ar + ' سجل ' + n0(s.n) + ' تسجيل، وبلغ ذروته في ' + peakMa), no);
        c.bars(MX, 1.85, 8.1, 4.7, { labels: r.months.map(function (m) { return mlabel(m, c.lang === 'ar' ? 'ar' : 'en'); }), values: r.mv, color: pr.color, title: c.t(T('Enrollments by month', 'التسجيلات حسب الشهر')), name: pr.en });
        card(c, 9.0, 1.85, 3.73, 4.7); c.oval(9.25, 2.1, 0.22, 0.22, { fill: pr.color }); c.text(c.t(T(pr.en + ' summary', 'ملخص ' + pr.ar)), 9.6, 2.03, 3.0, 0.35, { size: 15, bold: true, color: COL.INK, valign: 'middle' });
        var rows = [[n0(s.n), T('enrolled', 'مسجل')], [n0(s.done), T('completed (' + rt + '%)', 'مكتمل (' + rt + '%)')], r.target > 0 ? (r.target > s.n ? [n0(r.target - s.n), T('to reach the target of ' + n0(r.target), 'للوصول إلى المستهدف ' + n0(r.target))] : [n0(s.n - r.target), T('above the target of ' + n0(r.target), 'فوق المستهدف ' + n0(r.target))]) : [n0(r.mv[r.peak]), T('in the peak month (' + peakM + ')', 'في شهر الذروة (' + peakMa + ')')]];
        if (r.base && r.base.n > 0) rows.push([pc(s.n, r.base.n) + '%', T('of the ' + n0(r.base.n) + ' ' + r.base.en + ' in these schools', 'من ' + n0(r.base.n) + ' ' + r.base.ar + ' في هذه المدارس')]);
        var gap = rows.length > 3 ? 0.98 : 1.2, y0 = rows.length > 3 ? 2.5 : 2.65;
        rows.forEach(function (a, i) { var y = y0 + i * gap; c.text(a[0], 9.25, y, 3.3, 0.6, { size: 30, bold: true, color: COL.INK }); c.text(c.t(a[1]), 9.25, y + 0.6, 3.3, 0.45, { size: 13, color: COL.MUTE, valign: 'top' }); }); } });
      slides.push({ id: 'sta-' + k, name: T(pr.en + ': status of enrollments', pr.ar + ': حالة التسجيلات'), section: k, draw: function (c, no) {
        var q = s.not_started;
        frame(c, T(rt + '% of ' + pr.en + ' enrollments are completed, and ' + n0(q) + ' have not started', rt + '% من تسجيلات ' + pr.ar + ' مكتملة، و' + n0(q) + ' لم يبدأوا'), no);
        c.donut(MX, 1.85, 4.2, 4.4, { values: ST.map(function (x) { return s[x[0]]; }), colors: ST.map(function (x) { return x[1]; }), hole: 66 });
        c.text([{ text: n0(s.n), options: { size: 32, bold: true, color: COL.INK, breakLine: true } }, { text: c.t(T('enrolled', 'مسجل')), options: { size: 13, color: COL.MUTE } }], MX + 1.1, 3.55, 2.0, 1.0, { align: 'center', valign: 'middle' });
        ST.forEach(function (x, i) { var y = 1.85 + i * 0.9; card(c, 5.1, y, 3.2, 0.78); c.oval(5.3, y + 0.26, 0.26, 0.26, { fill: x[1] }); c.text(n0(s[x[0]]), 5.7, y + 0.06, 2.5, 0.42, { size: 22, bold: true, color: COL.INK, valign: 'middle' }); c.text(c.t(x[2]) + '  |  ' + pc(s[x[0]], s.n) + '%', 5.7, y + 0.46, 2.55, 0.28, { size: 11, color: COL.MUTE, valign: 'middle' }); });
        c.text(c.t(T('By role', 'حسب الدور')), 8.65, 1.85, 4.1, 0.35, { size: 15, bold: true, color: COL.INK });
        var rl = r.roles.slice(0, 6); c.table(8.65, 2.3, 4.08, { cols: [{ w: 1.78, align: 'left' }, { w: 1.0, align: 'right' }, { w: 1.3, align: 'right' }], head: [c.t(T('Role', 'الدور')), c.t(T('Enrolled', 'المسجلون')), c.t(T('Completion', 'نسبة الإكمال'))], rows: rl.map(function (x) { return [x.role, n0(x.n), pc(x.done, x.n) + '%']; }), rowH: 0.56, size: 12 });
        if (r.roles.length > 6) c.text(c.t(T('Largest 6 of ' + r.roles.length + ' roles shown.', 'أكبر 6 أدوار من ' + r.roles.length + ' معروضة.')), 8.65, 2.3 + 0.56 * 7 + 0.1, 4.1, 0.3, { size: 10, color: COL.MUTE }); } });
      if (k === 'Accreditation' && certs && certs.total > 0) slides.push({ id: 'cer', name: T('Accreditation: certificate health', 'الاعتماد: صلاحية الشهادات'), section: k, draw: function (c, no) {
        var vp = pc(certs.valid, certs.total), paths = Object.keys(certs.byPath).map(function (p) { return Object.assign({ p: p }, certs.byPath[p]); }).sort(function (a, b) { return b.total - a.total; }).slice(0, 4);
        frame(c, T(vp + '% of certificates are valid (' + n0(certs.valid) + ' of ' + n0(certs.total) + ')', vp + '% من الشهادات سارية (' + n0(certs.valid) + ' من ' + n0(certs.total) + ')'), no);
        c.donut(MX, 1.85, 4.4, 4.4, { values: [certs.valid, certs.total - certs.valid], colors: [COL.TEAL, 'D6DEE8'], hole: 68 }); c.text([{ text: vp + '%', options: { size: 40, bold: true, color: COL.INK, breakLine: true } }, { text: c.t(T('valid', 'سارية')), options: { size: 14, color: COL.MUTE } }], MX + 1.2, 3.45, 2.0, 1.2, { align: 'center', valign: 'middle' });
        c.text(c.t(T('Valid certificates by path', 'الشهادات السارية حسب المسار')), 5.7, 1.85, 6.5, 0.35, { size: 18, bold: true, color: COL.INK });
        paths.forEach(function (p, i) { var y = 2.4 + i * 1.05, bw = 6.9, v = pc(p.valid, p.total); c.text(p.p, 5.7, y, 3.5, 0.35, { size: 15, bold: true, color: COL.INK }); c.text(c.t(T(v + '% valid', v + '% سارية')), 5.7 + bw - 2.3, y, 2.3, 0.35, { size: 15, bold: true, color: COL.TEAL, align: 'right' });
          c.rect(5.7, y + 0.42, bw, 0.26, { fill: COL.SOFT, radius: 0.13 }); if (p.valid > 0) c.rect(5.7, y + 0.42, Math.max(bw * p.valid / p.total, 0.26), 0.26, { fill: COL.TEAL, radius: 0.13 }); c.text(c.t(T(n0(p.valid) + ' valid  |  ' + n0(p.expired) + ' expired', n0(p.valid) + ' سارية  |  ' + n0(p.expired) + ' منتهية')), 5.7, y + 0.72, 6, 0.26, { size: 12, color: COL.MUTE }); });
        c.text(c.t(T('All certificates held in this scope, whatever the report period. A certificate is valid for three years.', 'كل الشهادات ضمن النطاق بغض النظر عن فترة التقرير. مدة صلاحية الشهادة ثلاث سنوات.')), 5.7, 6.45, 7, 0.3, { size: 10, color: COL.MUTE }); } });
    });

    // group table
    var gids = {}; progs.forEach(function (k) { Object.keys(P[k].groups).forEach(function (g) { gids[g] = 1; }); });
    // v3.25: one table slide for school groups, or for schools (when the scope is schools). unit = 'group' | 'school'
    function tableSlide(id, unit, ids, nameOf, countOf, nameEn, nameAr, titleEn, titleAr) {
      var sch = unit === 'school', maxRows = sch ? 11 : 8;
      slides.push({ id: id, name: T(nameEn, nameAr), draw: function (c, no) {
        var list = ids.map(function (g) { var row = { g: g, name: nameOf(g), v: progs.map(function (k) { return countOf(k, g); }) }; row.t = row.v.reduce(function (a, b) { return a + b; }, 0); return row; }).sort(function (a, b) { return b.t - a.t; });
        var top = list.slice(0, maxRows), rest = list.slice(maxRows), rows = top.map(function (x) { return [x.name].concat(x.v.map(n0), [n0(x.t)]); });
        if (rest.length) rows.push([c.t(sch ? T('Other schools (' + rest.length + ')', 'مدارس أخرى (' + rest.length + ')') : T('Other groups (' + rest.length + ')', 'مجموعات أخرى (' + rest.length + ')'))].concat(progs.map(function (k, i) { return n0(rest.reduce(function (a, x) { return a + x.v[i]; }, 0)); }), [n0(rest.reduce(function (a, x) { return a + x.t; }, 0))]));
        rows.push([c.t(T('Total', 'الإجمالي'))].concat(progs.map(function (k, i) { return n0(list.reduce(function (a, x) { return a + x.v[i]; }, 0)); }), [n0(list.reduce(function (a, x) { return a + x.t; }, 0))]));
        frame(c, T(list.length + ' ' + titleEn + ', led by ' + top[0].name, list.length + ' ' + titleAr + '، وفي المقدمة ' + iso(top[0].name)), no);
        var cw = (W - 2 * MX - 4.2) / (progs.length + 1);
        c.table(MX, 1.85, W - 2 * MX, { cols: [{ w: 4.2, align: 'left' }].concat(progs.map(function () { return { w: cw, align: 'right' }; }), [{ w: cw, align: 'right' }]), head: [c.t(sch ? T('School', 'المدرسة') : T('School group', 'مجموعة المدارس'))].concat(progs.map(function (k) { return c.lang === 'ar' ? PROG[k].ar : PROG[k].en; }), [c.t(T('Total', 'الإجمالي'))]), rows: rows, rowH: rows.length > 10 ? 0.34 : rows.length > 9 ? 0.4 : 0.46, size: rows.length > 10 ? 11 : 12, totalRow: true });
        c.text(c.t(sch ? T('Enrollments by school, ' + periodEn + '.', 'التسجيلات حسب المدرسة، ' + periodAr + '.') : T('Enrollments by school group, ' + periodEn + '.', 'التسجيلات حسب مجموعة المدارس، ' + periodAr + '.')), MX, 6.55, 10, 0.28, { size: 10, color: COL.MUTE }); } });
    }
    var gidList = Object.keys(gids);
    if (gidList.length > 1 && o.groupTable !== false) tableSlide('groups', o.unit === 'school' ? 'school' : 'group', gidList, function (g) { return (D.groupNames[g] || [(o.unit === 'school' ? 'School ' : 'Group ') + g])[0]; }, function (k, g) { return P[k].groups[g] || 0; }, o.unit === 'school' ? 'School table' : 'Group table', o.unit === 'school' ? 'جدول المدارس' : 'جدول المجموعات', o.unit === 'school' ? 'schools' : 'school groups', o.unit === 'school' ? 'مدرسة' : 'مجموعة مدارس');
    // school-by-school table for group reports: o.schools = { program: { sid: enrollments } }, D.schoolNames = { sid: [school, group] }
    if (o.schools && o.unit !== 'school') { var sids = {}; progs.forEach(function (k) { Object.keys(o.schools[k] || {}).forEach(function (x) { sids[x] = 1; }); }); sids = Object.keys(sids); if (sids.length > 1) tableSlide('schools', 'school', sids, function (x) { return (D.schoolNames && D.schoolNames[x] ? D.schoolNames[x][0] : 'School ' + x); }, function (k, x) { return (o.schools[k] || {})[x] || 0; }, 'School table', 'جدول المدارس', 'schools', 'مدرسة'); }

    // next steps
    var nx = o.next && o.next.length ? o.next : defaultNext(P, progs, o.lang);
    slides.push({ id: 'next', name: T('Next steps', 'الخطوات التالية'), draw: function (c, no) {
      frame(c, T('One focused action per program will lift completions', 'إجراء واحد مركز لكل برنامج لرفع نسب الإكمال'), no);
      var ics = { bell: A.i_bell, rocket: A.i_rocket, redo: A.i_redo, check: A.i_check };
      nx.slice(0, 3).forEach(function (a, i) { var x = MX + i * 4.1, w = 3.9, col = PROG[a.k] ? (PROG[a.k].color === COL.GOLD ? 'C98A00' : PROG[a.k].color) : COL.BRAND; card(c, x, 1.9, w, 3.9); badge(c, ics[a.icon] || A.i_check, x + 0.3, 2.15, 0.7, col); c.text(c.lang === 'ar' ? PROG[a.k].ar : PROG[a.k].en, x + 1.15, 2.25, w - 1.4, 0.5, { size: 14, bold: true, color: COL.MUTE, valign: 'middle' });
        c.text(c.lang === 'ar' ? a.title.ar : a.title.en, x + 0.3, 3.15, w - 0.6, 0.85, { size: 19, bold: true, color: COL.INK }); c.text(c.lang === 'ar' ? a.text.ar : a.text.en, x + 0.3, 4.0, w - 0.6, 1.1, { size: 14, color: COL.MUTE }); if (a.when) c.text(a.when, x + 0.3, 5.15, 2.2, 0.34, { size: 12, bold: true, color: COL.BRAND, fill: COL.TINT, align: 'center', valign: 'middle' }); }); } });

    // closing
    slides.push({ id: 'close', name: T('Closing', 'الختام'), draw: function (c, no) { darkFrame(c, no); c.text(c.t(T('Thank you', 'شكرا لكم')), MX, 2.6, 8, 1.0, { size: 54, bold: true, color: 'FFFFFF', valign: 'middle' }); if (c.lang === 'both') c.text('شكرا لكم', MX, 3.6, 8, 0.6, { size: 26, color: COL.CYAN });
      c.text(c.t(T('Your Partner Success Manager is ready to walk through any slide with your team.', 'مدير نجاح الشركاء لديكم جاهز لمراجعة أي شريحة مع فريقكم.')), MX, 4.6, 7.2, 0.9, { size: 18, color: COL.PALE }); if (o.contact) c.text(o.contact, MX, 5.6, 7, 0.4, { size: 16, bold: true, color: COL.GOLD }); } });
    return { slides: slides, progs: progs, P: P, next: nx, skipped: o.programs.filter(function (k) { return progs.indexOf(k) < 0; }) };
  }
  function defaultNext(P, progs, lang) {
    return progs.slice(0, 3).map(function (k) { var s = P[k].st, m = Math.max(s.inactive, s.not_started, s.in_progress), a;
      if (m === s.not_started) a = { icon: 'rocket', title: T('Start the ' + n0(s.not_started) + ' who have not started', 'ابدأوا مع ' + n0(s.not_started) + ' لم يبدأوا'), text: T('Offer a guided first session and a direct link to the first course for each role.', 'قدموا جلسة أولى موجهة ورابطا مباشرا لأول دورة لكل دور.') };
      else if (m === s.inactive) a = { icon: 'bell', title: T('Re-engage ' + n0(s.inactive) + ' inactive learners', 'أعيدوا تفعيل ' + n0(s.inactive) + ' متعلم غير نشط'), text: T('Send a reminder series from school leaders and offer a short live refresher.', 'أرسلوا سلسلة تذكيرات من قادة المدارس وقدموا جلسة مراجعة قصيرة مباشرة.') };
      else a = { icon: 'check', title: T('Help ' + n0(s.in_progress) + ' learners finish', 'ساعدوا ' + n0(s.in_progress) + ' متعلم على الإنهاء'), text: T('Share a progress list with each school and set a completion date for the term.', 'شاركوا قائمة التقدم مع كل مدرسة وحددوا موعدا للإكمال خلال الفصل.') };
      a.k = k; a.when = ''; return a; });
  }

  /* ------------------------------------------------------------------ render API */
  function renderHtml(model, lang, idx, root, no) { var c = Canvas(HtmlBack(root), lang); model.slides[idx].draw(c, no); }
  function slideEl(model, lang, idx, no) { var d = document.createElement('div'); d.className = 'dk-slide'; d.style.cssText = 'position:relative;width:' + W + 'in;height:' + H + 'in;overflow:hidden;background:#fff;'; d.dir = 'ltr'; renderHtml(model, lang, idx, d, no); return d; }
  function toPptx(model, lang, include, fileName) {
    var pres = new window.PptxGenJS(); pres.layout = 'LAYOUT_WIDE'; pres.title = 'Programs Report'; pres.author = 'Classera Partner Success'; pres.company = 'Classera'; pres.theme = { headFontFace: 'Calibri', bodyFontFace: 'Calibri' };
    var no = 0;
    model.slides.forEach(function (s, i) { if (!include[s.id]) return; no++; var sl = pres.addSlide(); var c = Canvas(PptxBack(pres, sl), lang); s.draw(c, no); });
    return pres.writeFile({ fileName: fileName });
  }
  window.PSReport = { build: build, slideEl: slideEl, toPptx: toPptx, PROG: PROG, ORDER: ORDER, W: W, H: H, ymList: ymList, mlabel: mlabel };
})();

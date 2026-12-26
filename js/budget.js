// ═══════════════════════════════════════════════════════════════
// budget.js — לשונית "תקציב": תכנון הכסף הזמין לחודש היעד (ברירת מחדל 06/2027)
// שני חלקים נפרדים:
//   1. מצב נוכחי — נגזר אך ורק מהמחירים בהוצאות (DATA): יתרה = price − paid לפריטים שלא סומנו "הושלם".
//   2. תוכנית — סכומי יעד לפי קבוצות, עם עדיפות. נשמרת ב-budget/ (לא משנה את ההוצאות).
// בנוסף: תקציב לחיפוש קבלן מיזוג (נטו/ברוטו) + תרחיש "מה אם נגדיל" + תמונות מצב לשמירה.
// קריאה בלבד מ-DATA, כתיבה רק ל-budget/. תלוי ב-legacy.js: DATA (מערך ההוצאות).
// ═══════════════════════════════════════════════════════════════
(function () {
  'use strict';
  const MH = window.MH;
  const db = MH.db;
  const ref = db.ref('budget');
  const esc = s => MH.esc(s);
  const num = v => { const n = Number(v); return isFinite(n) ? n : 0; };
  const fmt = n => (n == null || isNaN(n)) ? '—' : (n < 0 ? '−' : '') + Math.round(Math.abs(Number(n))).toLocaleString('he-IL') + '₪';
  const fmtK = n => MH.moneyK(n);

  // ── קבוצות תקציב. other = כל קטגוריה שלא שויכה (כולל קטגוריות מותאמות עתידיות) ──
  const BUCKETS = [
    { id: 'kitchen', label: 'מטבח (כולל אביזרים)', emoji: '🍳', cats: ['מטבח', 'אביזרי מטבח'], prio: 1 },
    { id: 'kappl',   label: 'מוצרי חשמל למטבח',    emoji: '🔌', cats: ['מטבח-מוצרי חשמל'], prio: 1 },
    { id: 'ac',      label: 'מיזוג אוויר',          emoji: '❄️', cats: ['מיזוג אוויר'], prio: 1 },
    { id: 'gyp',     label: 'גבס ותאורה',           emoji: '💡', cats: ['גבס', 'תאורה'], prio: 2 },
    { id: 'close',   label: 'משכנתא ובדק בית',      emoji: '🏦', cats: ['משכנתא', 'אנשי מקצוע'], prio: 2 },
    { id: 'furn',    label: 'ריהוט ווילונות',       emoji: '🛋️', cats: ['ריהוט'], prio: 3 },
    { id: 'home',    label: 'מוצרי חשמל לבית',      emoji: '📺', cats: ['מוצרי חשמל'], prio: 3 },
    { id: 'other',   label: 'שונות (דלתות, ריצוף, חיבורים, הובלה…)', emoji: '🧰', cats: null, prio: 3 },
  ];
  // קטגוריות שמחוץ לכסף הזמין כברירת מחדל: משולמות בתשלום האחרון / ממומנות במשכנתא
  const EXCL = [
    { key: 'inclIndex',   cat: 'מדד',          label: 'מדד תשומות בנייה (הערכה)' },
    { key: 'inclChanges', cat: 'שינוי דיירים', label: 'שינוי דיירים (ממומן במשכנתא)' },
  ];
  const PRIO_LABEL = { 1: '⭐ גבוהה', 2: 'בינונית', 3: 'נמוכה' };
  const DEFAULTS = { cash: 230000, month: '2027-06', reservePct: 10, inclIndex: false, inclChanges: false };

  let B = null, loaded = false, bound = false;
  const ui = { open: {}, acExtra: 0 };

  // ── CSS ─────────────────────────────────────────────────────────
  (function injectCss() {
    if (document.getElementById('bd-css')) return;
    const s = document.createElement('style'); s.id = 'bd-css';
    s.textContent = `
      .bd-card{background:var(--card);border-radius:16px;box-shadow:var(--shadow);padding:14px;margin-bottom:12px}
      .bd-title{display:flex;justify-content:space-between;align-items:center;gap:8px;font-weight:900;font-size:.95rem;margin-bottom:4px}
      .bd-title small{font-weight:600;font-size:.68rem;color:var(--muted)}
      .bd-sub{font-size:.72rem;color:var(--muted);line-height:1.5;margin-bottom:8px}
      .bd-hero{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin:8px 0}
      .bd-hero>div{background:var(--bg);border-radius:12px;padding:10px;font-size:.68rem;color:var(--muted)}
      .bd-hero b{display:block;font-size:1.05rem;color:var(--ink);font-variant-numeric:tabular-nums}
      .bd-hero .ok b{color:#15803d}.bd-hero .bad b{color:#b91c1c}
      .bd-bar{height:10px;border-radius:6px;background:#e5e7eb;overflow:hidden;display:flex;margin:6px 0 4px}
      .bd-bar i{display:block;height:100%}
      .bd-legend{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:.66rem;color:var(--muted)}
      .bd-legend i{display:inline-block;width:9px;height:9px;border-radius:2px;margin-inline-end:4px}
      .bd-warn{font-size:.72rem;color:#92400e;background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:8px 10px;margin-top:8px;line-height:1.55}
      .bd-info{font-size:.72rem;color:#1e3a8a;background:#eff6ff;border-radius:10px;padding:8px 10px;margin-top:8px;line-height:1.55}
      .bd-btn{border:1px solid var(--border);background:#fff;border-radius:10px;font-family:inherit;font-weight:800;font-size:.76rem;padding:8px 12px;cursor:pointer;min-height:38px;color:var(--ink)}
      .bd-btn.pri{background:var(--accent);color:#fff;border-color:var(--accent)}
      .bd-btns{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
      .bd-row{border-top:1px solid var(--border);padding:9px 0}
      .bd-row:first-of-type{border-top:none}
      .bd-line{display:flex;align-items:center;gap:8px}
      .bd-name{flex:1;min-width:0;font-weight:800;font-size:.84rem}
      .bd-name small{display:block;font-weight:500;color:var(--muted);font-size:.66rem}
      .bd-amt{text-align:left;font-variant-numeric:tabular-nums;white-space:nowrap;font-weight:900;font-size:.88rem}
      .bd-amt small{display:block;font-weight:600;font-size:.64rem;color:var(--muted)}
      .bd-amt .up{color:#b91c1c}.bd-amt .down{color:#15803d}
      .bd-pr{display:inline-block;font-size:.62rem;font-weight:800;border-radius:6px;padding:1px 6px;background:#fef3c7;color:#92400e;margin-inline-start:4px}
      .bd-pr.p2{background:#e0e7ff;color:#3730a3}.bd-pr.p3{background:#f1f5f9;color:#475569}
      details.bd-det summary{list-style:none;cursor:pointer}
      details.bd-det summary::-webkit-details-marker{display:none}
      .bd-items{margin:6px 0 2px;padding:6px 8px;background:var(--bg);border-radius:10px}
      .bd-it{display:flex;justify-content:space-between;gap:8px;font-size:.72rem;padding:3px 0}
      .bd-it span{min-width:0}.bd-it b{font-variant-numeric:tabular-nums;white-space:nowrap}
      .bd-it .np{color:#b45309;font-weight:700}
      .bd-big{font-size:1.5rem;font-weight:900;font-variant-numeric:tabular-nums}
      .bd-chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
      .bd-chip{border:1px solid var(--border);background:#fff;border-radius:18px;font-family:inherit;font-weight:800;font-size:.74rem;padding:7px 12px;cursor:pointer;min-height:36px}
      .bd-chip.on{background:var(--accent);color:#fff;border-color:var(--accent)}
      .bd-tbl{width:100%;border-collapse:collapse;font-size:.74rem;font-variant-numeric:tabular-nums}
      .bd-tbl td{padding:5px 2px;border-top:1px solid var(--border)}
      .bd-tbl td:last-child{text-align:left;font-weight:800;white-space:nowrap}
      .bd-form-row{display:grid;grid-template-columns:1fr 92px;gap:8px;align-items:end;margin-bottom:8px}
      .bd-form-row label{font-size:.78rem;font-weight:700}
      .bd-form-row select,.bd-form-row input{width:100%}
      .bd-chk{display:flex;align-items:center;gap:8px;font-size:.8rem;font-weight:600;margin:6px 0}
    `;
    document.head.appendChild(s);
  })();

  // ── חישוב ────────────────────────────────────────────────────────
  function expenses() { try { return (typeof DATA !== 'undefined' && Array.isArray(DATA)) ? DATA.filter(Boolean) : []; } catch (e) { return []; } }
  function settings() {
    const s = Object.assign({}, DEFAULTS, (B && typeof B === 'object') ? B : {});
    s.cash = num(s.cash); s.reservePct = num(s.reservePct);
    s.plan = (s.plan && typeof s.plan === 'object') ? s.plan : {};
    return s;
  }
  const roundUp = n => Math.max(0, Math.round(n));
  function bucketOf(cat) {
    const b = BUCKETS.find(x => x.cats && x.cats.includes(cat));
    return b ? b.id : 'other';
  }

  function model() {
    const S = settings();
    const bk = {};
    BUCKETS.forEach(b => { bk[b.id] = Object.assign({}, b, { rem: 0, n: 0, unpriced: 0, p4: 0, list: [] }); });
    const excl = EXCL.map(e => ({ ...e, include: !!S[e.key], rem: 0, n: 0 }));
    let p5n = 0, p5sum = 0;
    expenses().forEach(it => {
      if (Number(it.phase) === 5) { if (!it.done) { p5n++; p5sum += num(it.price) - num(it.paid); } return; }   // שלב 5 — מחוץ לתקציב
      if (it.done) return;
      const rem = num(it.price) - num(it.paid);
      const ex = excl.find(e => e.cat === it.cat);
      if (ex) { ex.rem += rem; ex.n++; if (!ex.include) return; }
      const b = bk[ex ? 'other' : bucketOf(it.cat)];
      const unpriced = !num(it.price) && !num(it.paid);
      if (!rem && !unpriced) return;
      b.rem += rem; b.n++; if (unpriced) b.unpriced++;
      if ((Number(it.phase) || 3) >= 4) b.p4 += rem;
      b.list.push({ desc: it.desc || '', cat: it.cat || '', rem, unpriced, phase: Number(it.phase) || 3 });
    });
    const list = BUCKETS.map(b => bk[b.id]);
    list.forEach(b => {
      const p = S.plan[b.id] || {};
      b.hasPlan = p.amount !== undefined && p.amount !== null;
      b.target = b.hasPlan ? num(p.amount) : roundUp(b.rem);
      b.prioNow = [1, 2, 3].includes(Number(p.prio)) ? Number(p.prio) : b.prio;
      b.list.sort((x, y) => Math.abs(y.rem) - Math.abs(x.rem));
    });
    const need = list.reduce((s, b) => s + b.rem, 0);
    const unpricedN = list.reduce((s, b) => s + b.unpriced, 0);
    const p4 = list.reduce((s, b) => s + b.p4, 0);
    const reserve = Math.round(S.cash * S.reservePct / 100);
    const targets = list.reduce((s, b) => s + b.target, 0);
    const free = S.cash - reserve - need;              // לפי המחירים בהוצאות
    const planFree = S.cash - reserve - targets;       // לפי התוכנית
    return { S, list, bk, excl, p5n, p5sum, need, unpricedN, p4, reserve, targets, free, planFree };
  }

  // תקציב לקבלן מיזוג: נטו (מהכיס) וברוטו (נטו + זיכוי הקבלן על המזגן שלא יותקן)
  function acBudget(M, targetAc) {
    const ac = M.bk.ac;
    const gyp = ac.list.filter(i => /גבס/.test(i.desc)).reduce((s, i) => s + i.rem, 0);
    const credit = ac.list.filter(i => i.rem < 0).reduce((s, i) => s + Math.abs(i.rem), 0);
    const net = targetAc - gyp;
    return { gyp, credit, net, gross: net + credit };
  }

  function monthLabel(ym) { const [y, m] = String(ym).split('-'); return m && y ? m + '/' + y.slice(2) : ym; }
  function monthsTo(ym) {
    const [y, m] = String(ym).split('-').map(Number); if (!y || !m) return null;
    const t = MH.today();
    return (y - t.getFullYear()) * 12 + (m - 1 - t.getMonth());
  }

  // ── רינדור ───────────────────────────────────────────────────────
  function prTag(p) { return '<span class="bd-pr' + (p === 1 ? '' : ' p' + p) + '">' + PRIO_LABEL[p] + '</span>'; }

  function itemsHtml(b) {
    if (!b.list.length) return '<div class="bd-items"><div class="bd-it"><span>אין פריטים פתוחים</span></div></div>';
    return '<div class="bd-items">' + b.list.map(i => '<div class="bd-it"><span>' + esc(i.desc) + (i.unpriced ? ' <span class="np">· ללא מחיר</span>' : '')
      + (i.phase >= 4 ? ' <small style="color:var(--muted)">· שלב 4</small>' : '') + '</span><b>' + (i.unpriced ? '—' : fmt(i.rem)) + '</b></div>').join('') + '</div>';
  }

  function heroCard(M) {
    const S = M.S, mt = monthsTo(S.month);
    const okFree = M.free >= 0;
    const segs = M.list.filter(b => b.rem > 0).map((b, i) => ({ b, c: SEG_COLORS[i % SEG_COLORS.length] }));
    const total = Math.max(S.cash, M.need + M.reserve, 1);
    const bar = segs.map(s => '<i style="width:' + (s.b.rem / total * 100).toFixed(2) + '%;background:' + s.c + '" title="' + esc(s.b.label) + '"></i>').join('')
      + '<i style="width:' + (M.reserve / total * 100).toFixed(2) + '%;background:#94a3b8" title="רזרבה"></i>';
    let h = '<section class="bd-card"><div class="bd-title"><span>🎯 תקציב ל-' + esc(monthLabel(S.month)) + '</span><small>' + (mt != null && mt > 0 ? 'בעוד ' + mt + ' חודשים' : '') + '</small></div>'
      + '<div class="bd-sub">הכסף הזמין החזוי מול ההוצאות הפתוחות כפי שהן מופיעות בלשונית ההוצאות. תשלום המסירה לקבלן אינו נכלל כאן.</div>'
      + '<div class="bd-hero">'
      + '<div><span>💰 כסף זמין צפוי</span><b>' + fmt(S.cash) + '</b></div>'
      + '<div><span>🧾 נדרש לפי ההוצאות</span><b>' + fmt(M.need) + '</b></div>'
      + '<div><span>🛟 רזרבה (' + S.reservePct + '%)</span><b>' + fmt(M.reserve) + '</b></div>'
      + '<div class="' + (okFree ? 'ok' : 'bad') + '"><span>' + (okFree ? '✅ נשאר פנוי' : '⚠️ חסר') + '</span><b>' + fmt(Math.abs(M.free)) + '</b></div></div>'
      + '<div class="bd-bar" role="img" aria-label="חלוקת הכסף הזמין">' + bar + '</div>'
      + '<div class="bd-legend">' + segs.map(s => '<span><i style="background:' + s.c + '"></i>' + esc(s.b.label.split(' (')[0]) + '</span>').join('') + '<span><i style="background:#94a3b8"></i>רזרבה</span></div>';
    if (M.unpricedN) h += '<div class="bd-warn">⚠️ ל-' + M.unpricedN + ' פריטים אין מחיר בהוצאות, ולכן "נדרש" נמוך מהאמת. כמו כן ' + esc('מיזוג אוויר') + ' מתומחר ' + fmt(M.bk.ac.rem) + ' בלבד, וזו ככל הנראה הערכת חסר (ראו חלק מיזוג למטה).</div>';
    h += '<div class="bd-btns"><button class="bd-btn pri" data-act="settings">⚙️ הגדרות תקציב</button><button class="bd-btn" data-act="snap">📸 שמור תמונת מצב</button></div>';
    h += snapLine(M);
    return h + '</section>';
  }
  const SEG_COLORS = ['#ef4444', '#4a9cc7', '#0ea5e9', '#f59e0b', '#8b5cf6', '#10b981', '#ec4899', '#64748b'];

  function snapsArr() {
    const o = B && B.snaps; if (!o || typeof o !== 'object') return [];
    return Object.keys(o).map(k => Object.assign({ key: k }, o[k])).filter(x => x && x.date)
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  }
  function snapLine(M) {
    const sn = snapsArr(); if (!sn.length) return '';
    const last = sn[sn.length - 1], d = M.need - num(last.need);
    return '<div class="bd-info">📸 תמונת המצב האחרונה: ' + esc(MH.date(last.date)) + ' — נדרש ' + fmt(last.need) + '. מאז ' + (Math.abs(d) < 1 ? 'אין שינוי' : (d > 0 ? 'עלה ב-' : 'ירד ב-') + fmt(Math.abs(d))) + '. (' + sn.length + ' תמונות שמורות)</div>';
  }

  function currentCard(M) {
    let h = '<section class="bd-card"><div class="bd-title"><span>🧾 מצב נוכחי — לפי המחירים בהוצאות</span><small>קריאה בלבד</small></div>'
      + '<div class="bd-sub">יתרה לתשלום = מחיר פחות מה ששולם, לפריטים שלא סומנו "הושלם". לחצו על שורה לפירוט הפריטים.</div>';
    M.list.forEach(b => {
      h += '<div class="bd-row"><details class="bd-det" data-det="cur-' + b.id + '"' + (ui.open['cur-' + b.id] ? ' open' : '') + '><summary><div class="bd-line">'
        + '<span style="font-size:1.2rem">' + b.emoji + '</span><div class="bd-name">' + esc(b.label) + '<small>' + b.n + ' פריטים'
        + (b.unpriced ? ' · <span style="color:#b45309">' + b.unpriced + ' ללא מחיר</span>' : '') + (b.p4 ? ' · ' + fmt(b.p4) + ' בשלב 4' : '') + '</small></div>'
        + '<div class="bd-amt">' + fmt(b.rem) + '</div></div></summary>' + itemsHtml(b) + '</details></div>';
    });
    h += '<div class="bd-row"><div class="bd-line"><div class="bd-name">סה״כ נדרש</div><div class="bd-amt">' + fmt(M.need) + '</div></div></div>';
    const ex = M.excl;
    h += '<div class="bd-sub" style="margin-top:6px">' + ex.map(e => (e.include ? '✅ כלול: ' : '➖ לא כלול: ') + esc(e.label) + ' ' + fmt(e.rem)).join(' · ')
      + '. אפשר לשנות בהגדרות התקציב.</div>';
    if (M.p5n) h += '<div class="bd-sub" style="margin-top:4px">🌿 שלב 5 (אחרי אכלוס, מחוץ לתקציב): ' + M.p5n + ' פריטים, ' + fmt(M.p5sum) + '. לא נספרים כאן.</div>';
    return h + '</section>';
  }

  function planCard(M) {
    const S = M.S;
    let h = '<section class="bd-card"><div class="bd-title"><span>🗂️ תוכנית תקציב לפי קטגוריות</span><small>עדיפות: ⭐ מטבח ומיזוג</small></div>'
      + '<div class="bd-sub">סכום יעד לכל קבוצה. עד שתערכו, היעד שווה למחיר בהוצאות. ההפרש מראה כמה מעל או מתחת למחיר הנוכחי.</div>';
    M.list.slice().sort((a, b) => a.prioNow - b.prioNow).forEach(b => {
      const d = b.target - b.rem;
      h += '<div class="bd-row"><div class="bd-line"><span style="font-size:1.2rem">' + b.emoji + '</span>'
        + '<div class="bd-name">' + esc(b.label) + prTag(b.prioNow) + '<small>מחיר בהוצאות ' + fmt(b.rem) + '</small></div>'
        + '<div class="bd-amt">' + fmt(b.target) + '<small>' + (Math.abs(d) < 1 ? 'ללא פער' : '<span class="' + (d > 0 ? 'up' : 'down') + '">' + (d > 0 ? '+' : '−') + fmt(Math.abs(d)).replace('−', '') + '</span>') + '</small></div></div></div>';
    });
    h += '<table class="bd-tbl"><tbody>'
      + '<tr><td>סה״כ יעדים</td><td>' + fmt(M.targets) + '</td></tr>'
      + '<tr><td>רזרבה (' + S.reservePct + '%)</td><td>' + fmt(M.reserve) + '</td></tr>'
      + '<tr><td>כסף זמין</td><td>' + fmt(S.cash) + '</td></tr>'
      + '<tr><td><b>' + (M.planFree >= 0 ? 'לא מוקצה' : 'חריגה מהכסף הזמין') + '</b></td><td style="color:' + (M.planFree >= 0 ? '#15803d' : '#b91c1c') + '">' + fmt(Math.abs(M.planFree)) + '</td></tr></tbody></table>';
    h += '<div class="bd-btns"><button class="bd-btn pri" data-act="plan">✏️ עריכת תוכנית ועדיפויות</button><button class="bd-btn" data-act="reset">↺ אפס למחירי ההוצאות</button></div>';
    return h + '</section>';
  }

  function acCard(M) {
    const ac = M.bk.ac, S = M.S;
    const tgt = ac.target;
    const cur = acBudget(M, ac.rem), plan = acBudget(M, tgt);
    const extra = ui.acExtra;
    const need = Math.max(0, extra - Math.max(0, M.free));
    const t3 = M.list.filter(b => b.prioNow === 3), t3sum = t3.reduce((s, b) => s + Math.max(0, b.rem), 0), t3p4 = t3.reduce((s, b) => s + Math.max(0, b.p4), 0);
    let h = '<section class="bd-card"><div class="bd-title"><span>❄️ תקציב לחיפוש קבלן מיזוג</span><small>' + (ac.hasPlan ? 'לפי התוכנית' : 'לפי ההוצאות') + '</small></div>'
      + '<div class="bd-sub">הסכום שאפשר לתת לקבלנים כתקרה בבקשת ההצעה. "נטו" הוא מה שיוצא מהכיס, "ברוטו" כולל זיכוי הקבלן על המזגן שלא יותקן (' + fmt(plan.credit) + '), שמקטין תשלום אחר.</div>'
      + '<div class="bd-hero"><div><span>תקרה נטו לקבלן</span><div class="bd-big">' + fmt(plan.net) + '</div></div>'
      + '<div><span>תקרה ברוטו להצעות</span><div class="bd-big">' + fmt(plan.gross) + '</div></div></div>'
      + '<table class="bd-tbl"><tbody><tr><td>תקציב קטגוריית מיזוג ' + (ac.hasPlan ? '(תוכנית)' : '(ההוצאות)') + '</td><td>' + fmt(tgt) + '</td></tr>'
      + '<tr><td>פחות: הנמכות גבס למיזוג (קבלן גבס)</td><td>' + fmt(-plan.gyp) + '</td></tr>'
      + '<tr><td>נטו לקבלן מיזוג</td><td>' + fmt(plan.net) + '</td></tr>'
      + '<tr><td>בהוצאות היום (ברוטו): ' + esc('מזגן מיני מרכזי + 3 עיליים + התקנה') + '</td><td>' + fmt(cur.gross) + '</td></tr></tbody></table>'
      + '<div class="bd-sub" style="margin-top:10px"><b>מה אם נגדיל את תקציב המיזוג?</b> בחרו תוספת כדי לראות ממה אפשר לממן אותה:</div>'
      + '<div class="bd-chips">' + [0, 10000, 20000, 30000, 40000].map(v => '<button class="bd-chip' + (extra === v ? ' on' : '') + '" data-act="extra" data-v="' + v + '">' + (v ? '+' + fmtK(v) : 'ללא') + '</button>').join('') + '</div>';
    if (extra > 0) {
      h += '<div class="' + (need > 0 ? 'bd-warn' : 'bd-info') + '">תוספת ' + fmt(extra) + ' → תקציב מיזוג ' + fmt(ac.rem + extra) + ' (ברוטו לקבלן ' + fmt(cur.gross + extra) + '). ';
      if (need === 0) h += 'מכוסה מהעודף הפנוי (' + fmt(M.free) + ').';
      else {
        h += 'העודף הפנוי הוא ' + fmt(Math.max(0, M.free)) + ', ולכן צריך לממן עוד ' + fmt(need) + '. מקורות אפשריים: '
          + '<br>• קבוצות בעדיפות נמוכה (' + t3.map(b => esc(b.label.split(' (')[0])).join(', ') + '): ' + fmt(t3sum) + ' בסך הכול, מזה ' + fmt(t3p4) + ' מתוכננים לשלב 4 (אחרי המסירה) וניתן להעביר להכנסות מאוחרות יותר.'
          + '<br>• הרזרבה (' + fmt(M.reserve) + '): לא מומלץ לגעת בה.'
          + '<br>' + (need <= t3sum ? 'בעקרון ניתן לכסות את הפער מצמצום קבוצות 3.' : 'גם צמצום מלא של קבוצות 3 לא מכסה את הפער, ולכן צריך כסף נוסף או וויתור על חלק מהדרישות (למשל VRF מול מיני מרכזי).');
      }
      h += '</div><div class="bd-btns"><button class="bd-btn pri" data-act="applyAc">קבע כתקציב המיזוג בתוכנית</button></div>';
    }
    h += '<div class="bd-btns"><button class="bd-btn" data-go="compare">⚖️ להשוואת הצעות מיזוג</button></div>';
    return h + '</section>';
  }

  function render() {
    const root = document.getElementById('bd-root');
    if (!root) return;
    if (!loaded) { root.innerHTML = '<div class="loading"><div class="spinner"></div><div>טוען תקציב...</div></div>'; return; }
    if (!expenses().length) { root.innerHTML = '<div class="loading"><div class="spinner"></div><div>טוען הוצאות...</div></div>'; return; }
    const M = model();
    root.innerHTML = heroCard(M) + currentCard(M) + planCard(M) + acCard(M);
  }

  // ── עריכה ────────────────────────────────────────────────────────
  function save(patch) {
    MH.syncing();
    return ref.update(Object.assign({}, patch, { updated: MH.todayISO(), by: MH.me || '' })).then(MH.saved, MH.saveError);
  }

  function settingsSheet() {
    const S = settings();
    MH.sheet({
      title: '⚙️ הגדרות תקציב',
      html: '<div class="bd-form-row"><div><label>💰 כסף זמין צפוי (₪)</label><input type="number" inputmode="numeric" name="cash" min="0" step="1000" value="' + esc(S.cash) + '"></div>'
        + '<div><label>חודש יעד</label><input type="month" name="month" value="' + esc(S.month) + '"></div></div>'
        + '<div class="bd-form-row"><div><label>🛟 רזרבה לבלת"מ (% מהכסף הזמין)</label><input type="number" inputmode="numeric" name="reservePct" min="0" max="50" step="1" value="' + esc(S.reservePct) + '"></div><div></div></div>'
        + '<div class="mh-note">סמנו קטגוריות שיוצאות מהכסף הזמין הזה כדי לכלול אותן בחישוב:</div>'
        + EXCL.map(e => '<label class="bd-chk"><input type="checkbox" name="' + e.key + '"' + (S[e.key] ? ' checked' : '') + '> ' + esc(e.label) + '</label>').join(''),
      onSave: el => {
        const v = MH.formValues(el);
        if (!(v.cash >= 0) || v.cash === null) { MH.toast('⚠️ הזינו סכום תקין'); return false; }
        if (!v.month) { MH.toast('⚠️ בחרו חודש יעד'); return false; }
        const pct = Math.min(50, Math.max(0, v.reservePct == null ? 0 : v.reservePct));
        return save({ cash: v.cash, month: v.month, reservePct: pct, inclIndex: !!v.inclIndex, inclChanges: !!v.inclChanges });
      },
    });
  }

  function planSheet() {
    const M = model();
    MH.sheet({
      title: '✏️ תוכנית תקציב',
      html: '<div class="mh-note">הזינו סכום יעד לכל קבוצה ורמת עדיפות. ההוצאות עצמן לא ישתנו.</div>'
        + M.list.map(b => '<div class="bd-form-row"><div><label>' + b.emoji + ' ' + esc(b.label) + ' <small style="color:var(--muted)">(בהוצאות ' + fmt(b.rem) + ')</small></label>'
          + '<input type="number" inputmode="numeric" name="a_' + b.id + '" min="0" step="100" value="' + esc(Math.round(b.target)) + '"></div>'
          + '<div><label>עדיפות</label><select name="p_' + b.id + '">' + [1, 2, 3].map(p => '<option value="' + p + '"' + (b.prioNow === p ? ' selected' : '') + '>' + PRIO_LABEL[p] + '</option>').join('') + '</select></div></div>').join(''),
      onSave: el => {
        const v = MH.formValues(el), plan = {};
        for (const b of M.list) {
          const a = v['a_' + b.id];
          if (a == null || a < 0) { MH.toast('⚠️ סכום לא תקין ב: ' + b.label); return false; }
          plan[b.id] = { amount: Math.round(a), prio: Number(v['p_' + b.id]) || b.prio };
        }
        return save({ plan });
      },
    });
  }

  function resetPlan() {
    return MH.confirm('לאפס את התוכנית כך שכל יעד יהיה שווה למחיר בהוצאות?', 'כן, אפס').then(ok => {
      if (!ok) return;
      const M = model(), plan = {};
      M.list.forEach(b => { plan[b.id] = { amount: roundUp(b.rem), prio: b.prioNow }; });
      return save({ plan });
    });
  }

  function applyAc() {
    const M = model(), ac = M.bk.ac, plan = Object.assign({}, M.S.plan);
    plan.ac = { amount: roundUp(ac.rem + ui.acExtra), prio: 1 };
    ui.acExtra = 0;
    return save({ plan }).then(() => MH.toast('❄️ תקציב המיזוג עודכן בתוכנית'));
  }

  function snapshot() {
    const M = model();
    const rec = { date: MH.todayISO(), need: Math.round(M.need), cash: M.S.cash, unpriced: M.unpricedN, createdAt: Date.now(), by: MH.me || '', buckets: {} };
    M.list.forEach(b => { rec.buckets[b.id] = Math.round(b.rem); });
    return MH.keyed.add('budget/snaps', rec).then(() => MH.toast('📸 תמונת המצב נשמרה'));
  }

  function bind() {
    if (bound) return;
    const root = document.getElementById('bd-root'); if (!root) return;
    bound = true;
    root.addEventListener('click', e => {
      const g = e.target.closest('[data-go]');
      if (g) { if (typeof switchPage === 'function') switchPage(g.dataset.go); return; }
      const b = e.target.closest('[data-act]'); if (!b) return;
      const a = b.dataset.act;
      if (a === 'settings') settingsSheet();
      else if (a === 'plan') planSheet();
      else if (a === 'reset') resetPlan();
      else if (a === 'snap') snapshot();
      else if (a === 'extra') { ui.acExtra = Number(b.dataset.v) || 0; render(); }
      else if (a === 'applyAc') applyAc();
    });
    root.addEventListener('toggle', e => { const k = e.target.dataset && e.target.dataset.det; if (k) ui.open[k] = e.target.open; }, true);
  }

  ref.on('value', s => { B = s.val(); loaded = true; MH.refreshIfShown('budget'); MH.refreshIfShown('dash'); });
  MH.on('expenses', () => MH.refreshIfShown('budget'));
  MH.on('settings', () => MH.refreshIfShown('budget'));

  MH.registerPage('budget', { render() { bind(); render(); } });
  // סיכום קצר ללשונית "תמונת מצב"
  function summary() {
    const M = model();
    return { cash: M.S.cash, month: M.S.month, monthLabel: monthLabel(M.S.month), reservePct: M.S.reservePct, reserve: M.reserve, need: M.need, free: M.free, loaded };
  }
  window.BUDGET_API = { model, acBudget, summary };
})();

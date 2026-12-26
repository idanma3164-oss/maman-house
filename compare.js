// ═══════════════════════════════════════════════════════════════
// compare.js — לשונית השוואת מחירים: מיזוג אוויר + רכש רגיל (page: compare)
// Data: quotes/ — מערך הצעות. כל הצעה: {id, group:'ac'|'reg', topic, supplier, model, spec,
//        price, vatIncl, install, delivery, warranty, lead, link, notes, chosen, updated}
// כתיבה דרך MH.itemAdd / MH.itemUpdate / MH.itemRemove (בטוח בין שני מכשירים).
// עלות כוללת = מחיר (+ מע"מ אם לא כולל) + התקנה + הובלה.
// ═══════════════════════════════════════════════════════════════
(function () {
  'use strict';
  const MH = window.MH;
  const db = MH.db;
  const refQ = db.ref('quotes');
  const VAT = 0.18;                                      // מע"מ 18%

  const GROUPS = {
    ac:  { label: '❄️ מיזוג אוויר', color: '#4a9cc7' },
    reg: { label: '🛒 רכש רגיל',    color: '#e8763a' },
  };
  // הצעות לנושאים נפוצים — רק לעזר בהשלמה, לא נשמרות אם לא משתמשים בהן
  const PRESETS = {
    ac: [
      'מזגן מיני מרכזי — סלון',
      'מזגן עילי 1 כ״ס — חדר הורים',
      'מזגן עילי 1 כ״ס — חדר ילדים',
      'מזגן עילי 1 כ״ס — חדר נוסף',
      'התקנה, צנרת וחשמל למזגנים',
    ],
    reg: [
      'מדיח כלים אינטגרלי',
      'תנור אינטגרלי',
      'מיקרוגל אינטגרלי',
      'כיריים אינדוקציה',
      'מקרר קו אפס',
      'טלוויזיה 75 אינץ׳ 4K',
      'מערכת סאונד לסלון',
      'תנורים למקלחות',
      'שולחן סלון',
      'מזנון',
      'מסגרת מיטה + מזרן — חדר הורים',
    ],
  };
  const TIPS = {
    ac: [
      '<b>קיבולת מול עומס:</b> הקיבולת (כ״ס / kW) צריכה להתאים לעומס הקירור של החדר (שטח, כיוון שמש, חלונות, קומה, אנשים ומכשירים). מזגן מגודל יתר מתחיל ומכבה במחזורים קצרים, ולכן לחות גבוהה ויעילות נמוכה.',
      '<b>יעילות עונתית:</b> SEER (קירור) ו-SCOP (חימום) מתארים את היעילות לאורך עונה, וככל שהם גבוהים יותר הצריכה נמוכה יותר. אלה מדדים עונתיים ולא EER רגעי.',
      '<b>מדחס Inverter:</b> מדחס DC מווסת מהירות ברציפות במקום הפעלה/כיבוי. החיסכון העיקרי מתקבל בחלקי עומס, שהם רוב שעות ההפעלה.',
      '<b>חומר קירור:</b> R32 ו-R1234yf (HFO) הם A2L (דליקות קלה) עם GWP נמוך יחסית. R410A הוא GWP גבוה יותר. כדאי לוודא את הסוג בהצעה ולהתאים לנוהל ההתקנה של המתקין.',
      '<b>מה כלול במחיר ההתקנה:</b> אורך וקוטר צנרת, כבל חשמל, ניקוז, תליה, פיקוד/WiFi, והסמכת התקנה. כל אלה משנים את העלות הכוללת מעבר למחיר היחידה.',
      '<b>יחידה חיצונית:</b> מיקום (מרפסת/גג), רעש במדד dB(A), מרווחי אוורור, ואישור ועד הבית אם נדרש. בדקו את זה לפני שמזמינים.',
    ],
    reg: [
      '<b>השוו עלות כוללת:</b> מחיר כולל מע״מ + משלוח + התקנה + סילוק ישן. מחיר מבצע בלי משלוח עלול להיות יקר יותר בסוף.',
      '<b>אחריות:</b> בדקו אם האחריות של היבואן הרשמי או של החנות, ומה זמן התגובה לשירות בישראל.',
      '<b>מידות ונישה:</b> בדקו מידות לפי השרטוט הסופי של המטבח והחדר, כולל מרווחי אוורור לתנור ולמדיח.',
      '<b>צריכת אנרגיה:</b> תווית אנרגיה למדיח, מקרר ומזגן קובעת את העלות השוטפת לאורך השנים.',
      '<b>יבואן רשמי מול מקביל:</b> בדקו מי מספק את האחריות ואת השירות, כי זה משתנה מאוד בין השניים.',
    ],
  };

  let Q = [];
  let loaded = false;
  let group = 'ac';
  let tipsOpen = false;
  let bound = false;

  // ── CSS ─────────────────────────────────────────────────────────
  (function injectCss() {
    if (document.getElementById('cmp-css')) return;
    const s = document.createElement('style'); s.id = 'cmp-css';
    s.textContent = `
      .cmp-seg{display:flex;background:var(--card);border-radius:14px;padding:4px;box-shadow:var(--shadow);margin-bottom:10px}
      .cmp-seg button{flex:1;border:none;background:none;padding:10px 6px;border-radius:10px;font-family:inherit;font-weight:800;font-size:.85rem;color:var(--muted);cursor:pointer;min-height:40px}
      .cmp-seg button.on{background:var(--accent);color:#fff}
      .cmp-sum{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:10px}
      .cmp-sum div{background:var(--card);border-radius:12px;padding:10px 6px;text-align:center;box-shadow:var(--shadow);font-size:.68rem;color:var(--muted)}
      .cmp-sum b{display:block;font-size:.95rem;color:var(--ink)}
      .cmp-tips{background:#fffbeb;border:1px solid #fde68a;border-radius:12px;padding:8px 12px;margin-bottom:10px;font-size:.78rem;line-height:1.6}
      .cmp-tips summary{font-weight:800;cursor:pointer;color:#92400e;min-height:28px}
      .cmp-tips ul{margin:6px 0 2px;padding-right:18px}
      .cmp-tips li{margin-bottom:6px}
      .cmp-card{background:var(--card);border-radius:16px;box-shadow:var(--shadow);padding:12px;margin-bottom:12px}
      .cmp-head{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid var(--border)}
      .cmp-topic{font-weight:900;font-size:.92rem}
      .cmp-meta{font-size:.7rem;color:var(--muted);white-space:nowrap}
      .cmp-offer{display:flex;gap:8px;align-items:flex-start;padding:10px;border-radius:12px;border:1px solid var(--border);margin-bottom:6px;background:#fff}
      .cmp-offer.best{border-color:#86efac;background:#f0fdf4}
      .cmp-offer.chosen{border:2px solid var(--accent);background:#eff6ff}
      .cmp-rank{min-width:26px;font-weight:900;font-size:.85rem;color:var(--muted);padding-top:2px}
      .cmp-main{flex:1;min-width:0}
      .cmp-sup{font-weight:800;font-size:.85rem}
      .cmp-sub{font-size:.72rem;color:var(--muted);margin-top:2px}
      .cmp-break{font-size:.7rem;color:var(--muted);margin-top:4px;line-height:1.5}
      .cmp-note{font-size:.7rem;color:#374151;margin-top:4px;white-space:pre-line}
      .cmp-tot{text-align:left;min-width:78px}
      .cmp-tot b{display:block;font-size:.95rem}
      .cmp-tot small{display:block;font-size:.66rem;color:var(--muted)}
      .cmp-diff{font-size:.66rem;color:#b91c1c}
      .cmp-diff.best{color:#15803d;font-weight:800}
      .cmp-acts{display:flex;flex-direction:column;gap:4px;align-items:stretch}
      .cmp-acts button,.cmp-acts a{border:1px solid var(--border);background:#fff;border-radius:8px;font-family:inherit;font-size:.72rem;font-weight:700;padding:5px 8px;cursor:pointer;text-decoration:none;color:var(--ink);text-align:center;min-height:30px;display:flex;align-items:center;justify-content:center}
      .cmp-acts .pick.on{background:var(--accent);color:#fff;border-color:var(--accent)}
      .cmp-add{width:100%;padding:11px;border:2px dashed #cbd5e1;background:none;border-radius:12px;font-family:inherit;font-weight:800;color:var(--accent);cursor:pointer;font-size:.85rem;margin-top:4px;min-height:44px}
      .cmp-empty{text-align:center;color:var(--muted);font-size:.85rem;padding:24px 10px;background:var(--card);border-radius:14px;box-shadow:var(--shadow)}
      .cmp-row{display:grid;grid-template-columns:1fr 1fr;gap:8px}
      .cmp-chk{display:flex;align-items:center;gap:6px;font-size:.8rem;font-weight:600;padding-top:18px}
    `;
    document.head.appendChild(s);
  })();

  // ── חישוב ────────────────────────────────────────────────────────
  const num = v => (v === null || v === undefined || v === '' || isNaN(Number(v))) ? 0 : Number(v);
  function totalOf(q) {
    const base = num(q.price);
    const withVat = q.vatIncl === false ? base * (1 + VAT) : base;
    return withVat + num(q.install) + num(q.delivery);
  }
  const fmt = n => (n == null || isNaN(n)) ? '—' : Math.round(Number(n)).toLocaleString('he-IL') + '₪';
  const esc = s => MH.esc(s);
  const normTopic = t => String(t || '').replace(/\s+/g, ' ').trim();

  function topicsOf(g) {
    const map = {};
    Q.filter(q => q.group === g).forEach(q => {
      const k = normTopic(q.topic) || 'ללא נושא';
      (map[k] = map[k] || []).push(q);
    });
    return Object.keys(map).sort((a, b) => a.localeCompare(b, 'he')).map(k => ({
      topic: k,
      offers: map[k].slice().sort((a, b) => totalOf(a) - totalOf(b)),
    }));
  }

  // ── רינדור ───────────────────────────────────────────────────────
  function render() {
    const root = document.getElementById('cmp-root');
    if (!root) return;
    if (!loaded) { root.innerHTML = '<div class="loading"><div class="spinner"></div><div>טוען השוואות...</div></div>'; return; }
    const topics = topicsOf(group);
    const offersCount = topics.reduce((s, t) => s + t.offers.length, 0);
    const chosenTotal = topics.reduce((s, t) => {
      const c = t.offers.find(o => o.chosen);
      return s + (c ? totalOf(c) : 0);
    }, 0);
    const unpicked = topics.filter(t => !t.offers.some(o => o.chosen)).length;

    const seg = '<div class="cmp-seg">'
      + Object.keys(GROUPS).map(g => '<button data-group="' + g + '" class="' + (g === group ? 'on' : '') + '">' + GROUPS[g].label + '</button>').join('')
      + '</div>';
    const sum = '<div class="cmp-sum">'
      + '<div><b>' + topics.length + '</b>' + (topics.length === 1 ? 'נושא' : 'נושאים') + '</div>'
      + '<div><b>' + offersCount + '</b>' + (offersCount === 1 ? 'הצעה' : 'הצעות') + '</div>'
      + '<div><b>' + fmt(chosenTotal) + '</b>נבחר (לתקציב)' + (unpicked ? '<br>' + unpicked + ' ללא בחירה' : '') + '</div>'
      + '</div>';
    const tips = '<details class="cmp-tips" data-tips' + (tipsOpen ? ' open' : '') + '><summary>📘 ' + (group === 'ac' ? 'מה להשוות במזגנים' : 'מה להשוות ברכש') + '</summary><ul>'
      + TIPS[group].map(t => '<li>' + t + '</li>').join('') + '</ul></details>';

    const body = topics.length
      ? topics.map(t => renderTopic(t)).join('')
      : '<div class="cmp-empty">עדיין אין הצעות ב' + esc(GROUPS[group].label.replace(/^\S+\s/, '')) + '.<br>הוסיפו הצעה ראשונה, והיא תיכנס אוטומטית לנושא המתאים.</div>';

    const addBtn = '<button class="cmp-add" data-act="new-topic">＋ נושא חדש להשוואה</button>';
    const dl = '<datalist id="cmpTopics">' + PRESETS[group].map(p => '<option value="' + esc(p) + '">').join('') + topics.map(t => '<option value="' + esc(t.topic) + '">').join('') + '</datalist>';

    root.innerHTML = seg + sum + tips + body + addBtn + dl;
  }

  function renderTopic(t) {
    const best = t.offers[0] ? totalOf(t.offers[0]) : 0;
    const hasChosen = t.offers.some(o => o.chosen);
    const rows = t.offers.map((o, i) => {
      const tot = totalOf(o);
      const diff = tot - best;
      const cls = (i === 0 ? ' best' : '') + (o.chosen ? ' chosen' : '');
      const vatTxt = o.vatIncl === false ? '+ מע״מ' : 'כולל מע״מ';
      const parts = ['מחיר ' + fmt(o.price) + ' ' + vatTxt];
      if (num(o.install)) parts.push('התקנה ' + fmt(o.install));
      if (num(o.delivery)) parts.push('הובלה ' + fmt(o.delivery));
      const sub = [o.spec, o.warranty != null && o.warranty !== '' ? 'אחריות ' + o.warranty + ' שנ׳' : '', o.lead ? 'אספקה ' + o.lead + ' ימים' : ''].filter(Boolean).join(' · ');
      const link = /^https?:\/\//i.test(o.link || '') ? '<a href="' + esc(o.link) + '" target="_blank" rel="noopener">🔗 הצעה</a>' : '';
      return '<div class="cmp-offer' + cls + '">'
        + '<div class="cmp-rank">' + (i === 0 ? '🏅' : '#' + (i + 1)) + '</div>'
        + '<div class="cmp-main">'
        +   '<div class="cmp-sup">' + esc(o.supplier || '—') + (o.model ? ' · ' + esc(o.model) : '') + '</div>'
        +   (sub ? '<div class="cmp-sub">' + esc(sub) + '</div>' : '')
        +   '<div class="cmp-break">' + esc(parts.join(' · ')) + '</div>'
        +   (o.notes ? '<div class="cmp-note">' + esc(o.notes) + '</div>' : '')
        + '</div>'
        + '<div class="cmp-tot"><b>' + fmt(tot) + '</b><small>עלות כוללת</small>'
        +   (i === 0 ? '<div class="cmp-diff best">הזולה ביותר</div>' : '<div class="cmp-diff">+' + fmt(diff) + '</div>')
        + '</div>'
        + '<div class="cmp-acts">'
        +   '<button class="pick' + (o.chosen ? ' on' : '') + '" data-act="pick" data-id="' + esc(o.id) + '">' + (o.chosen ? '📌 נבחר' : 'בחר') + '</button>'
        +   '<button data-act="edit" data-id="' + esc(o.id) + '">✏️ ערוך</button>'
        +   link
        + '</div>'
        + '</div>';
    }).join('');
    return '<div class="cmp-card">'
      + '<div class="cmp-head"><div class="cmp-topic">' + esc(t.topic) + '</div>'
      + '<div class="cmp-meta">' + t.offers.length + (t.offers.length === 1 ? ' הצעה' : ' הצעות') + (hasChosen ? ' · ✓ נבחר' : ' · טרם נבחר') + '</div></div>'
      + rows
      + '<button class="cmp-add" data-act="new-offer" data-topic="' + esc(t.topic === 'ללא נושא' ? '' : t.topic) + '" style="margin-top:2px;min-height:36px;font-size:.78rem">＋ הצעה לנושא הזה</button>'
      + '</div>';
  }

  // ── פעולות ───────────────────────────────────────────────────────
  function findQ(id) { return Q.find(q => q.id === id) || null; }

  // בחירה: מסמנים הצעה אחת כנבחרת לכל נושא, ומבטלים את השאר באותו נושא
  function pick(id) {
    const q = findQ(id); if (!q) return;
    const before = MH.snap(q);
    const turnOn = !q.chosen;
    if (turnOn) {
      Q.filter(x => x.group === q.group && normTopic(x.topic) === normTopic(q.topic) && x.chosen && x.id !== q.id)
        .forEach(s => { const sb = MH.snap(s); MH.itemUpdate(refQ, sb, Object.assign({}, sb, { chosen: false })); });
    }
    MH.itemUpdate(refQ, before, Object.assign({}, before, { chosen: turnOn }));
    MH.toast(turnOn ? '📌 ההצעה נבחרה' : 'הבחירה בוטלה');
  }

  function openForm(existing, presetTopic) {
    const isEdit = !!existing;
    const v = existing || {};
    const before = isEdit ? MH.snap(existing) : null;
    const val = (k, d = '') => (v[k] === null || v[k] === undefined) ? d : esc(v[k]);
    const html =
      '<label class="mh-lbl">נושא / מה רוכשים</label>'
      + '<input name="topic" list="cmpTopics" value="' + esc(isEdit ? v.topic : (presetTopic || '')) + '" placeholder="למשל: מזגן עילי 1 כ״ס — חדר הורים">'
      + '<div class="cmp-row"><div><label class="mh-lbl">ספק / חנות</label><input name="supplier" value="' + val('supplier') + '"></div>'
      + '<div><label class="mh-lbl">דגם / מק״ט</label><input name="model" value="' + val('model') + '"></div></div>'
      + '<label class="mh-lbl">מפרט עיקרי</label>'
      + '<input name="spec" value="' + val('spec') + '" placeholder="למשל: 2.5kW · SEER 7.1 · R32 · Inverter">'
      + '<div class="cmp-row"><div><label class="mh-lbl">מחיר (₪)</label><input type="number" name="price" min="0" step="1" value="' + val('price') + '"></div>'
      + '<label class="cmp-chk"><input type="checkbox" name="vatIncl"' + (v.vatIncl === false ? '' : ' checked') + '> המחיר כולל מע״מ</label></div>'
      + '<div class="cmp-row"><div><label class="mh-lbl">התקנה (₪)</label><input type="number" name="install" min="0" step="1" value="' + val('install') + '"></div>'
      + '<div><label class="mh-lbl">הובלה / משלוח (₪)</label><input type="number" name="delivery" min="0" step="1" value="' + val('delivery') + '"></div></div>'
      + '<div class="cmp-row"><div><label class="mh-lbl">אחריות (שנים)</label><input type="number" name="warranty" min="0" step="0.5" value="' + val('warranty') + '"></div>'
      + '<div><label class="mh-lbl">זמן אספקה (ימים)</label><input type="number" name="lead" min="0" step="1" value="' + val('lead') + '"></div></div>'
      + '<label class="mh-lbl">קישור להצעה</label><input name="link" value="' + val('link') + '" placeholder="https://...">'
      + '<label class="mh-lbl">הערות</label><textarea name="notes" rows="2">' + (isEdit && v.notes ? esc(v.notes) : '') + '</textarea>';

    MH.sheet({
      title: isEdit ? '✏️ עריכת הצעה' : '➕ הצעה חדשה',
      html,
      saveLabel: isEdit ? 'שמור שינויים' : 'שמור הצעה',
      onSave(sh) {
        const f = MH.formValues(sh);
        const topic = normTopic(f.topic);
        if (!topic) { MH.toast('⚠️ חובה לציין נושא'); return false; }
        if (!f.supplier && !f.model) { MH.toast('⚠️ הזינו ספק או דגם'); return false; }
        if (!(f.price > 0)) { MH.toast('⚠️ הזינו מחיר גדול מאפס'); return false; }
        const rec = {
          group,
          topic,
          supplier: f.supplier || '',
          model: f.model || '',
          spec: f.spec || '',
          price: f.price,
          vatIncl: !!f.vatIncl,
          install: f.install || 0,
          delivery: f.delivery || 0,
          warranty: f.warranty == null ? null : f.warranty,
          lead: f.lead == null ? null : f.lead,
          link: /^https?:\/\//i.test(f.link || '') ? f.link : '',
          notes: f.notes || '',
          updated: MH.todayISO(),
        };
        if (isEdit) {
          MH.itemUpdate(refQ, before, Object.assign({}, before, rec));
          MH.toast('✏️ ההצעה עודכנה');
        } else {
          rec.chosen = false;
          MH.itemAdd(refQ, rec);
          MH.toast('✅ ההצעה נוספה');
        }
      },
      danger: isEdit ? {
        label: '🗑️ מחק הצעה',
        async onClick() {
          const ok = await MH.confirm('למחוק את ההצעה של ' + (existing.supplier || existing.model || 'הספק') + '?', 'כן, מחק');
          if (!ok) return false;
          MH.itemRemove(refQ, before);
          MH.toast('🗑️ ההצעה נמחקה');
        },
      } : undefined,
    });
  }

  // ── Bind (פעם אחת) ───────────────────────────────────────────────
  function bind() {
    if (bound) return;
    const root = document.getElementById('cmp-root');
    if (!root) return;
    bound = true;
    root.addEventListener('click', e => {
      const g = e.target.closest('[data-group]');
      if (g) { group = g.dataset.group; render(); return; }
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const act = b.dataset.act;
      if (act === 'pick') pick(b.dataset.id);
      else if (act === 'edit') { const q = findQ(b.dataset.id); if (q) openForm(q); }
      else if (act === 'new-offer') openForm(null, b.dataset.topic || '');
      else if (act === 'new-topic') openForm(null, '');
    });
    // שמירת מצב פתיחת ההסבר בין רינדורים
    root.addEventListener('toggle', e => { if (e.target.matches && e.target.matches('[data-tips]')) tipsOpen = e.target.open; }, true);
  }

  refQ.on('value', s => {
    Q = MH.toArr(s.val());
    loaded = true;
    MH.refreshIfShown('compare');
  });

  MH.registerPage('compare', {
    render() { bind(); render(); },
  });
})();

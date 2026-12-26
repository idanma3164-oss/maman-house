// ═══════════════════════════════════════════════════════════════
// shopping.js — רשימת קניות נפרדת לפריטים קטנים (אביזרי מטבח)
// הנתונים הם אותם פריטי expenses (קטגוריה SHOP_CAT) — אין כפילות ואין שינוי בסכומים.
// בסכימה הראשית מופיעה שורה אחת בלבד, ולחיצה עליה פותחת את הרשימה המלאה.
// תלוי ב-legacy.js: DATA, refData, openItemSheet, askDelete, renderAll, SHOP_CAT
// ═══════════════════════════════════════════════════════════════
(function () {
  'use strict';
  const MH = window.MH;
  const esc = s => MH.esc(s);
  const fmt = n => (n == null || isNaN(n)) ? '—' : Math.round(Number(n)).toLocaleString('he-IL') + '₪';

  // ── CSS (מוזרק פעם אחת) ─────────────────────────────────────────
  (function injectCss() {
    if (document.getElementById('shop-css')) return;
    const s = document.createElement('style'); s.id = 'shop-css';
    s.textContent = `
      .shop-ov{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:250;display:none;align-items:flex-end;justify-content:center}
      .shop-ov.open{display:flex}
      .shop-box{background:var(--bg);width:100%;max-width:640px;height:92vh;border-radius:20px 20px 0 0;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 -6px 24px rgba(0,0,0,.2)}
      .shop-top{display:flex;justify-content:space-between;align-items:center;padding:14px 16px;background:var(--card);border-bottom:1px solid var(--border)}
      .shop-title{font-weight:900;font-size:1rem}
      .shop-x{border:none;background:none;font-size:1.2rem;cursor:pointer;min-width:40px;min-height:40px}
      .shop-sum{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;padding:10px 12px;background:var(--card);border-bottom:1px solid var(--border);font-size:.7rem;color:var(--muted);text-align:center}
      .shop-sum b{display:block;font-size:.95rem;color:var(--ink)}
      .shop-tools{padding:10px 12px 4px}
      .shop-add{width:100%;padding:11px;border:none;border-radius:12px;background:var(--accent);color:#fff;font-family:inherit;font-weight:800;font-size:.85rem;cursor:pointer}
      .shop-list{overflow-y:auto;flex:1;padding:8px 12px 28px;-webkit-overflow-scrolling:touch}
      .shop-empty{text-align:center;color:var(--muted);padding:30px 10px;font-size:.85rem}
      .shop-row{display:flex;align-items:center;gap:8px;background:var(--card);border-radius:12px;padding:10px;margin-bottom:6px;box-shadow:var(--shadow)}
      .shop-row.done{opacity:.55}
      .shop-chk{width:34px;height:34px;min-width:34px;border-radius:9px;border:2px solid #cbd5e1;background:#fff;font-weight:900;cursor:pointer;color:#fff;font-size:1rem;padding:0}
      .shop-chk.on{background:var(--green);border-color:var(--green)}
      .shop-name{flex:1;min-width:0;font-weight:700;font-size:.86rem}
      .shop-name small{display:block;font-weight:500;color:var(--muted);font-size:.7rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .shop-row.done .shop-name{text-decoration:line-through}
      .shop-price{font-size:.7rem;text-align:left;white-space:nowrap;color:var(--muted)}
      .shop-price b{color:var(--ink);display:block;font-size:.85rem}
      .shop-act{border:none;background:none;font-size:1rem;cursor:pointer;min-width:34px;min-height:34px;padding:0}
      .shop-line .cat-header{cursor:pointer}
    `;
    document.head.appendChild(s);
  })();

  // ── שורה אחת בסכימה הראשית (נקראת מ-renderCategories ב-legacy) ──
  window.renderShoppingLine = function (container, list) {
    if (!list || !list.length) return;
    const bought = list.filter(i => i.done).length;
    const total = list.reduce((s, i) => s + (i.price || 0), 0);
    const paid = list.reduce((s, i) => s + (i.paid || 0), 0);
    const rem = total - paid;
    const card = document.createElement('div');
    card.className = 'cat-card shop-line';
    card.innerHTML =
      '<div class="cat-header" role="button" tabindex="0" style="border-bottom-color:#ec4899">'
      + '<div class="cat-left"><span class="cat-emoji">🛒</span>'
      + '<div class="cat-info"><div class="cat-name" style="color:#ec4899">רשימת קניות — ' + esc(SHOP_CAT) + '</div>'
      + '<div class="cat-badge">' + bought + '/' + list.length + ' נקנו · לחצו לפתיחת הרשימה</div></div></div>'
      + '<div class="cat-amounts"><div class="cat-total">' + fmt(total) + '</div>'
      + '<div class="cat-remain' + (rem <= 0 ? ' zero' : '') + '">נותר ' + fmt(rem) + '</div></div>'
      + '<span class="cat-toggle">›</span></div>';
    card.querySelector('.cat-header').addEventListener('click', openShopping);
    card.querySelector('.cat-header').addEventListener('keydown', e => { if (e.key === 'Enter') openShopping(); });
    container.appendChild(card);
  };

  // ── מסך הרשימה המלאה ────────────────────────────────────────────
  function ensureOverlay() {
    let ov = document.getElementById('shopOverlay');
    if (ov) return ov;
    ov = document.createElement('div');
    ov.id = 'shopOverlay'; ov.className = 'shop-ov';
    ov.innerHTML =
      '<div class="shop-box">'
      + '<div class="shop-top"><div class="shop-title">🛒 רשימת קניות — ' + esc(SHOP_CAT) + '</div>'
      + '<button class="shop-x" aria-label="סגור" data-shop="close">✕</button></div>'
      + '<div class="shop-sum" id="shopSum"></div>'
      + '<div class="shop-tools"><button class="shop-add" data-shop="add">＋ פריט חדש לרשימה</button></div>'
      + '<div class="shop-list" id="shopList"></div>'
      + '</div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', e => {
      if (e.target === ov) return closeShopping();
      const b = e.target.closest('[data-shop],[data-chk],[data-edit],[data-del]');
      if (!b) return;
      if (b.dataset.shop === 'close') return closeShopping();
      if (b.dataset.shop === 'add') {
        openItemSheet(null);                              // טופס הפריט הקיים של הוצאות
        const c = document.getElementById('af-cat'); if (c) c.value = SHOP_CAT;
        return;
      }
      const idx = Number(b.dataset.chk ?? b.dataset.edit ?? b.dataset.del);
      if (!DATA[idx]) return;
      if (b.dataset.chk !== undefined) toggleDone(idx);
      else if (b.dataset.edit !== undefined) openItemSheet(idx);
      else if (b.dataset.del !== undefined) askDelete(idx);
    });
    return ov;
  }

  function listItems() {
    return DATA.map((it, idx) => ({ it, idx })).filter(x => x.it.cat === SHOP_CAT)
      .sort((a, b) => (a.it.done ? 1 : 0) - (b.it.done ? 1 : 0)
        || String(a.it.desc || '').localeCompare(String(b.it.desc || ''), 'he'));
  }

  function renderShopping() {
    const ov = document.getElementById('shopOverlay');
    if (!ov) return;
    const rows = listItems();
    const all = rows.map(r => r.it);
    const total = all.reduce((s, i) => s + (i.price || 0), 0);
    const paid = all.reduce((s, i) => s + (i.paid || 0), 0);
    const bought = all.filter(i => i.done).length;
    document.getElementById('shopSum').innerHTML =
      '<div><b>' + all.length + '</b>פריטים</div>'
      + '<div><b>' + bought + '</b>נקנו</div>'
      + '<div><b>' + fmt(total) + '</b>תקציב</div>'
      + '<div><b>' + fmt(total - paid) + '</b>נותר</div>';
    const list = document.getElementById('shopList');
    if (!rows.length) { list.innerHTML = '<div class="shop-empty">אין עדיין פריטים ברשימה. הוסיפו פריט בכפתור למעלה.</div>'; return; }
    list.innerHTML = rows.map(({ it, idx }) => {
      const qty = it.qty && it.qty !== 1 ? ' · כמות ' + it.qty : '';
      const sub = [it.notes ? String(it.notes).split('\n')[0] : '', qty.replace(/^ · /, '')].filter(Boolean).join(' · ');
      return '<div class="shop-row' + (it.done ? ' done' : '') + '">'
        + '<button class="shop-chk' + (it.done ? ' on' : '') + '" data-chk="' + idx + '" aria-label="סמן כנקנה">' + (it.done ? '✓' : '') + '</button>'
        + '<div class="shop-name">' + esc(it.desc) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</div>'
        + '<div class="shop-price">' + (it.price ? '<b>' + fmt(it.price) + '</b>' : '<b>ללא מחיר</b>')
        + (it.paid ? 'שולם ' + fmt(it.paid) : '') + '</div>'
        + '<button class="shop-act" data-edit="' + idx + '" aria-label="ערוך">✏️</button>'
        + '<button class="shop-act" data-del="' + idx + '" aria-label="מחק">🗑️</button>'
        + '</div>';
    }).join('');
  }

  // סימון "נקנה" — אותו דפוס כמו בשאר המודול: עדכון שדה done בלבד (MH.arrSet)
  function toggleDone(idx) {
    setItemDone(idx, !DATA[idx].done);                    // ✓ = שולם במלואו (כמו בלשונית ההוצאות)
    renderAll();                                          // מעדכן גם את השורה בסכימה
  }

  function openShopping() {
    const ov = ensureOverlay();
    ov.classList.add('open');
    renderShopping();
  }
  function closeShopping() {
    const ov = document.getElementById('shopOverlay');
    if (ov) ov.classList.remove('open');
  }
  // נקרא מ-renderAll (legacy) כדי שהרשימה הפתוחה תתעדכן אחרי כל שינוי
  window.refreshShoppingIfOpen = function () {
    const ov = document.getElementById('shopOverlay');
    if (ov && ov.classList.contains('open')) renderShopping();
  };
  // ESC סוגר את המסך
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeShopping(); });
})();

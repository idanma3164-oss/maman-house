// ═══════════════════════════════════════════════════════════════
// view.js — התאמת תצוגה: אייפון / מחשב נייד / אוטומטי
// הבחירה נשמרת במכשיר בלבד (localStorage), כי היא תלויה בגודל המסך של אותו מכשיר.
//   auto    — מסך ברוחב 1024px ומעלה = תצוגת מחשב, אחרת תצוגת אייפון
//   phone   — עמודה צרה (גם על מסך רחב, בצורת "טלפון" במרכז)
//   desktop — תפריט צד, עמודות מרובות, חלונות עריכה במרכז (פועל ברוחב 900px ומעלה)
// נטען ב-<head> כדי שהתצוגה תקבע לפני הציור הראשון (בלי הבהוב).
// ═══════════════════════════════════════════════════════════════
(function () {
  'use strict';
  const KEY = 'mh_view';
  const root = document.documentElement;
  const get = () => { try { const v = localStorage.getItem(KEY); return v === 'phone' || v === 'desktop' ? v : 'auto'; } catch (e) { return 'auto'; } };
  const set = v => { try { if (v === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, v); } catch (e) {} };
  const mq = window.matchMedia ? window.matchMedia('(min-width:1024px)') : { matches: false };
  const effective = pref => pref === 'auto' ? (mq.matches ? 'desktop' : 'phone') : pref;

  function apply() {
    const pref = get();
    root.setAttribute('data-view', effective(pref));
    root.setAttribute('data-view-pref', pref);
    document.querySelectorAll('[data-view-set]').forEach(b => b.classList.toggle('on', b.getAttribute('data-view-set') === pref));
    const q = document.getElementById('viewQuick');
    if (q) { const v = effective(pref); q.textContent = v === 'desktop' ? '💻' : '📱'; q.title = v === 'desktop' ? 'תצוגת מחשב — לחצו למעבר לתצוגת אייפון' : 'תצוגת אייפון — לחצו למעבר לתצוגת מחשב'; }
  }
  window.MH_VIEW = {
    get, apply,
    set(v) { set(v); apply(); },
    toggle() { set(effective(get()) === 'desktop' ? 'phone' : 'desktop'); apply(); },
  };

  const st = document.createElement('style'); st.id = 'view-css';
  st.textContent = `
#viewQuick{display:none}
.view-seg{display:flex;gap:6px;margin-top:8px}
.view-seg button{flex:1;border:1.5px solid var(--border);background:var(--bg);border-radius:12px;padding:12px 6px;font-family:inherit;font-weight:800;font-size:.82rem;cursor:pointer;color:var(--muted);min-height:48px}
.view-seg button.on{border-color:var(--accent);background:var(--blue-50,#eff6ff);color:var(--accent)}
.view-note{font-size:.74rem;color:var(--muted);line-height:1.6;margin-top:8px}

/* ── תצוגת אייפון על מסך רחב: עמודה צרה במרכז ── */
@media (min-width:521px){
  html[data-view="phone"] .page{max-width:480px}
  html[data-view="phone"] .top-header{padding-inline:max(16px,calc((100% - 480px)/2 + 16px))}
  html[data-view="phone"] .bottom-nav{left:50%;right:auto;width:480px;transform:translateX(-50%);border-inline:1px solid var(--border)}
  html[data-view="phone"] .add-fab{right:max(16px,calc((100% - 480px)/2 + 16px))}
  html[data-view="phone"] .sheet{left:50%;right:auto;width:480px;max-width:100%;margin-left:-240px}
}
@media (min-width:700px){ #viewQuick{display:flex} }

/* ── תצוגת מחשב נייד ── */
@media (min-width:900px){
  html[data-view="desktop"] body{padding-bottom:32px;padding-right:208px}
  html[data-view="desktop"] .top-header{padding-inline:28px;margin-right:-208px}
  html[data-view="desktop"] .page{max-width:1120px;margin:0 auto;padding:20px 24px 40px}
  html[data-view="desktop"] #page-compare,html[data-view="desktop"] #page-docs,html[data-view="desktop"] #page-tasks,html[data-view="desktop"] #page-settings{max-width:860px}
  /* תפריט צד (בצד ימין, כמו בעברית) */
  html[data-view="desktop"] .bottom-nav{top:58px;bottom:0;left:auto;right:0;width:208px;height:auto;flex-direction:column;justify-content:flex-start;gap:4px;padding:14px 10px;border-top:none;border-inline-start:1px solid var(--border);box-shadow:-2px 0 10px rgba(0,0,0,.05);overflow-y:auto}
  html[data-view="desktop"] .bottom-nav .nav-btn{flex:none;flex-direction:row;justify-content:flex-start;gap:12px;padding:0 14px;min-height:46px;font-size:.88rem;border-radius:12px;text-align:start;line-height:1.2;width:100%}
  html[data-view="desktop"] .bottom-nav .nav-icon{font-size:1.25rem}
  html[data-view="desktop"] .bottom-nav .nav-btn:hover{background:var(--bg)}
  html[data-view="desktop"] .bottom-nav .nav-btn.active{background:var(--blue-50,#eff6ff);color:var(--accent)}
  html[data-view="desktop"] .add-fab{bottom:28px;right:236px}
  /* עמודות מרובות */
  html[data-view="desktop"] .dash-grid{grid-template-columns:repeat(4,1fr)}
  html[data-view="desktop"] #catContainer{display:grid;grid-template-columns:1fr 1fr;gap:14px;align-items:start}
  html[data-view="desktop"] #catContainer .cat-card{margin-bottom:0}
  html[data-view="desktop"] #bd-root{display:grid;grid-template-columns:1fr 1fr;gap:14px;align-items:start}
  html[data-view="desktop"] #bd-root>.bd-card{margin-bottom:0}
  html[data-view="desktop"] #bd-root>.loading{grid-column:1/-1}
  /* חלונות עריכה: במרכז ולא על כל הרוחב */
  html[data-view="desktop"] .sheet{left:50%;right:auto;width:620px;max-width:calc(100% - 32px);margin-left:-310px;border-radius:20px 20px 0 0}
  html[data-view="desktop"] .confirm-box{border-radius:20px;max-width:440px;margin-bottom:20vh}
  html[data-view="desktop"] .cat-header:hover,html[data-view="desktop"] .item-row:hover{background:#f8fafc}
}
`;
  document.head.appendChild(st);
  apply();
  if (mq.addEventListener) mq.addEventListener('change', apply); else if (mq.addListener) mq.addListener(apply);
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-view-set]');
    if (b) { MH_VIEW.set(b.getAttribute('data-view-set')); return; }
    if (e.target.closest && e.target.closest('#viewQuick')) MH_VIEW.toggle();
  });
  document.addEventListener('DOMContentLoaded', apply);
})();

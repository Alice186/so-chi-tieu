'use strict';
/* ---------- Tiện ích ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Math.round(n).toLocaleString('vi-VN');
const vnd = n => `<span class="num">${fmt(n)} ₫</span>`;
const short = n => n >= 1e9 ? (n / 1e9).toFixed(1).replace('.', ',') + ' tỷ' : n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' tr' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const p2 = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
const daysIn = m => new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate();
const addM = (m, k) => { const d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1 + k, 1); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}`; };
const monthName = m => `Tháng ${+m.slice(5, 7)}/${m.slice(0, 4)}`;
const dayName = s => {
  const d = new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8));
  const t = `${['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'][d.getDay()]}, ${+s.slice(8)}/${+s.slice(5, 7)}`;
  return s === today() ? 'Hôm nay, ' + t.split(', ')[1] : t;
};
const digits = s => +String(s).replace(/\D/g, '').slice(0, 12) || 0;
const fold = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

/* ---------- Dữ liệu ---------- */
const defaults = () => ({
  v: 1, m: 2, theme: 'olive', tx: [], budgets: {}, rules: [], lastBackup: '',
  cats: [
    ['an', 'e', 'bowl', 'Ăn uống'], ['cho', 'e', 'cart', 'Đi chợ'], ['caphe', 'e', 'cup', 'Cà phê'], ['dilai', 'e', 'car', 'Đi lại'],
    ['nha', 'e', 'house', 'Nhà ở'], ['hoadon', 'e', 'bolt', 'Điện nước'], ['muasam', 'e', 'bag', 'Mua sắm'], ['suckhoe', 'e', 'cross', 'Sức khoẻ'],
    ['congviec', 'e', 'laptop', 'Công việc'], ['giaitri', 'e', 'play', 'Giải trí'], ['hocphi', 'e', 'book', 'Học tập'], ['hieuhi', 'e', 'gift', 'Hiếu hỉ'], ['khac', 'e', 'dots', 'Khác'],
    ['luong', 'i', 'brief', 'Lương'], ['thuong', 'i', 'star', 'Thưởng'], ['lamthem', 'i', 'clock', 'Làm thêm'], ['chothue', 'i', 'key', 'Cho thuê nhà'], ['thukhac', 'i', 'coins', 'Thu khác'],
  ].map(([id, type, e, n]) => ({ id, type, e, n })),
});
let S = defaults(), db = null;
// Safari đôi khi treo hoặc mất kết nối dữ liệu, nhất là khi app vừa ở nền ra: có hạn chờ, rồi mở lại và thử tiếp.
const limit = p => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new DOMException('Quá thời gian chờ', 'TimeoutError')), 8000))]);
const openDB = () => limit(new Promise((ok, no) => {
  const r = indexedDB.open('so-chi-tieu', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => { const d = r.result; d.onclose = () => { if (db === d) db = null; }; ok(r.result); };
  r.onerror = () => no(r.error);
}));
async function withDB(fn) {
  for (let i = 0; ; i++) {
    try { db ||= await openDB(); return await limit(fn(db)); }
    catch (e) { try { db?.close(); } catch { } db = null; if (i === 2) throw e; await new Promise(r => setTimeout(r, 300 * (i + 1))); }
  }
}
const kvGet = k => withDB(d => new Promise((ok, no) => { const r = d.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
const kvPut = (k, v) => withDB(d => new Promise((ok, no) => {
  const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k);
  t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error);
}));
// Ghi lần lượt từng lần một, để lần thử lại của bản cũ không đè lên bản mới.
let queue = Promise.resolve();
const save = () => queue = queue.then(() => kvPut('state', S)).catch(() => toast('Chưa lưu được dữ liệu! Hãy sao lưu trong Cài đặt rồi mở lại app.'));
const cat = id => S.cats.find(c => c.id === id) || { e: 'dots', n: 'Đã xoá', type: 'e' };
// Icon nét vẽ có tên trong ICONS; danh mục cũ dùng emoji vẫn hiện được.
const hue = e => ICONS[e]?.[1] ?? 215;
const chip = e => `<span class="e" style="--h:${hue(e)}">${ICONS[e] ? svg(ICONS[e][2]) : esc(e)}</span>`;
const THEMES = { olive: 'Olive', bien: 'Biển', hoagiay: 'Hoa giấy', la: 'Lá', cam: 'Cam', muc: 'Mực' };
// Dữ liệu của bản đầu: đổi emoji mặc định sang icon mới, thêm mục Cho thuê nhà.
function upgrade(s) {
  if (s.m === 2) return s;
  const old = ['🍜', '🛒', '☕️', '🛵', '🏠', '💡', '🛍️', '💊', '💻', '🎬', '📚', '🎁', '📌', '💼', '🏆', '🧰', '💰'];
  const now = ['bowl', 'cart', 'cup', 'car', 'house', 'bolt', 'bag', 'cross', 'laptop', 'play', 'book', 'gift', 'dots', 'brief', 'star', 'clock', 'coins'];
  for (const c of s.cats) c.e = now[old.indexOf(c.e)] || c.e;
  if (!s.cats.some(c => c.id === 'chothue')) s.cats.push({ id: 'chothue', type: 'i', e: 'key', n: 'Cho thuê nhà' });
  s.m = 2; return s;
}
const sum = (list, type) => list.reduce((a, t) => a + (t.type === type ? t.amt : 0), 0);
const ofMonth = m => S.tx.filter(t => t.date.startsWith(m));
const byCat = list => { const o = {}; for (const t of list) if (t.type === 'e') o[t.cat] = (o[t.cat] || 0) + t.amt; return Object.entries(o).sort((a, b) => b[1] - a[1]); };

// Khoản lặp hằng tháng: ghi bù mọi tháng đã đến hạn. `last` là tháng gần nhất đã ghi nên không ghi trùng.
function runRules() {
  let n = 0; const now = today();
  for (const r of S.rules) for (let m = addM(r.last, 1); ; m = addM(m, 1)) {
    const date = `${m}-${p2(Math.min(r.day, daysIn(m)))}`;
    if (date > now) break;
    S.tx.push({ id: uid(), type: r.type, amt: r.amt, cat: r.cat, note: r.note, date, ts: Date.now() });
    r.last = m; n++;
  }
  if (n) { save(); toast(`Đã tự ghi ${n} khoản lặp hằng tháng`); }
}

/* ---------- Màn hình ---------- */
let tab = 'ledger', month = today().slice(0, 7), q = '', toastT;
function toast(msg, label, fn) {
  const el = $('#toast'); el.innerHTML = `<span>${esc(msg)}</span>${label ? `<button>${esc(label)}</button>` : ''}`; el.hidden = false;
  if (label) el.querySelector('button').onclick = () => { el.hidden = true; fn(); };
  clearTimeout(toastT); toastT = setTimeout(() => el.hidden = true, 5000);
}
const monthNav = () => `<div class="month"><button data-act="prev" aria-label="Tháng trước">‹</button><b>${monthName(month)}</b><button data-act="next" aria-label="Tháng sau" ${month >= addM(today().slice(0, 7), 1) ? 'disabled' : ''}>›</button></div>`;
const bar = (v, max, h) => `<div ${h == null ? '' : `style="--h:${h}"`} class="bar ${h == null ? '' : 'tint'} ${v > max ? 'over' : ''}"><i style="width:${max ? Math.min(100, v / max * 100) : 0}%"></i></div>`;
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

function txList(list) {
  const days = {};
  for (const t of [...list].sort((a, b) => b.date.localeCompare(a.date) || b.ts - a.ts)) (days[t.date] ||= []).push(t);
  return Object.entries(days).map(([d, ts]) => `<div class="day"><span>${dayName(d)}${d.startsWith(today().slice(0, 4)) ? '' : '/' + d.slice(0, 4)}</span><span class="num">${sum(ts, 'e') ? '−' + fmt(sum(ts, 'e')) + ' ₫' : ''}</span></div>
    <div class="card">${ts.map(t => `<button class="row" data-act="edit" data-id="${esc(t.id)}">${chip(cat(t.cat).e)}<span class="t"><span>${esc(t.note || cat(t.cat).n)}</span>${t.note ? `<span class="sub">${esc(cat(t.cat).n)}</span>` : ''}</span><span class="num ${t.type === 'i' ? 'in' : ''}">${t.type === 'i' ? '+' : ''}${fmt(t.amt)} ₫</span></button>`).join('')}</div>`).join('');
}
const found = () => { const k = fold(q.trim()); return S.tx.filter(t => fold(t.note + ' ' + cat(t.cat).n).includes(k) || (/^\d[\d.]*$/.test(k) && String(t.amt).includes(k.replace(/\./g, '')))); };
function listHTML(list) {
  if (q.trim()) {
    const r = found();
    return r.length ? `<p class="sub" style="margin:14px 4px 0">${r.length} khoản, chi ${vnd(sum(r, 'e'))}</p>` + txList(r) : '<p class="empty">Không tìm thấy khoản nào.</p>';
  }
  return list.length ? txList(list) : '<p class="empty">Tháng này chưa có khoản nào.<br>Bấm + để ghi khoản đầu tiên.</p>';
}
const V = {
  ledger() {
    const list = ofMonth(month), out = sum(list, 'e'), inc = sum(list, 'i'), B = S.budgets.total || 0, cur = month === today().slice(0, 7);
    const left = B - out, days = daysIn(month) - +today().slice(8) + 1;
    const stale = S.tx.length >= 10 && (!S.lastBackup || (Date.now() - new Date(S.lastBackup)) > 30 * 864e5);
    return `${!standalone() ? '<div class="notice"><b>Cài app trước khi ghi.</b> Trong Safari, bấm Chia sẻ, chọn “Thêm vào MH chính”, rồi mở app từ biểu tượng mới. Dữ liệu ghi trong Safari không chuyển sang app.</div>' : ''}
    ${stale ? '<div class="notice">Đã hơn 30 ngày chưa sao lưu. <button class="link" data-act="backup">Sao lưu ngay</button></div>' : ''}
    ${monthNav()}<section class="card pad hero"><p class="sub">Đã chi</p><p class="big num">${fmt(out)} ₫</p>
    ${B ? `${bar(out, B)}<div class="pair sub"><span class="${left < 0 ? 'over' : ''}">${left < 0 ? 'Vượt' : 'Còn'} ${vnd(Math.abs(left))}</span>${cur && left > 0 ? `<span>${vnd(Math.floor(left / days))} mỗi ngày</span>` : ''}</div>` : ''}
    <div class="pair sub"><span>Thu ${vnd(inc)}</span><span>Chênh lệch ${vnd(inc - out)}</span></div></section>
    <input class="search" type="search" id="q" placeholder="Tìm ghi chú, danh mục, số tiền" aria-label="Tìm kiếm" value="${esc(q)}">
    <div id="list">${listHTML(list)}</div>`;
  },
  report() {
    const list = ofMonth(month), out = sum(list, 'e'), cs = byCat(list), prev = sum(ofMonth(addM(month, -1)), 'e');
    const ms = [-5, -4, -3, -2, -1, 0].map(k => addM(month, k)), vals = ms.map(m => sum(ofMonth(m), 'e')), mx = Math.max(...vals, 1);
    const diff = out - prev;
    return `<h1>Báo cáo</h1>${monthNav()}<section class="card pad hero"><p class="sub">Tổng chi</p><p class="big num">${fmt(out)} ₫</p>
    ${prev ? `<p class="sub">${diff ? `${diff > 0 ? 'Nhiều hơn' : 'Ít hơn'} cả tháng trước ${vnd(Math.abs(diff))}` : 'Bằng tháng trước'}</p>` : ''}</section>
    <h2>6 tháng gần đây</h2><section class="card pad"><div class="cols">${ms.map((m, i) => `<div class="${m === month ? 'now' : ''}"><span class="num">${vals[i] ? short(vals[i]) : ''}</span><i style="height:${vals[i] / mx * 72}%"></i><span>T${+m.slice(5)}</span></div>`).join('')}</div></section>
    <h2>Theo danh mục</h2>${cs.length ? `<div class="card">${cs.map(([id, v]) => `<button class="row" data-act="cattx" data-id="${esc(id)}">${chip(cat(id).e)}<span class="t"><span>${esc(cat(id).n)} <span class="sub">${v / out < .01 ? '&lt;1' : Math.round(v / out * 100)}%</span></span>${bar(v, cs[0][1], hue(cat(id).e))}</span><span class="num">${fmt(v)} ₫</span></button>`).join('')}</div>` : '<p class="empty">Chưa có khoản chi nào trong tháng này.</p>'}`;
  },
  budget() {
    const list = ofMonth(month), spent = Object.fromEntries(byCat(list)), out = sum(list, 'e');
    const line = (id, e, n, v) => { const B = S.budgets[id] || 0; return `<button class="row" data-act="setbudget" data-id="${esc(id)}">${chip(e)}<span class="t"><span>${esc(n)}</span>${B ? bar(v, B, hue(e)) + `<span class="sub ${v > B ? 'over' : ''}" style="margin-top:4px">${v > B ? 'Vượt' : v >= B * .8 ? 'Sắp hết, còn' : 'Còn'} ${fmt(Math.abs(B - v))} ₫</span>` : `<span class="sub">Đã chi ${fmt(v)} ₫</span>`}</span><span class="${B ? 'num' : 'link'}">${B ? fmt(B) + ' ₫' : 'Đặt mức'}</span></button>`; };
    return `<h1>Ngân sách</h1>${monthNav()}<div class="card">${line('total', 'wallet', 'Tổng chi mỗi tháng', out)}</div><h2>Từng danh mục</h2><div class="card">${S.cats.filter(c => c.type === 'e' && !c.off).map(c => line(c.id, c.e, c.n, spent[c.id] || 0)).join('')}</div>`;
  },
  settings() {
    const cats = t => `<div class="card">${S.cats.filter(c => c.type === t && !c.off).map(c => `<button class="row" data-act="editcat" data-id="${esc(c.id)}">${chip(c.e)}<span class="t"><span>${esc(c.n)}</span></span><span class="sub">Sửa</span></button>`).join('')}<button class="row link" data-act="newcat" data-id="${t}">Thêm danh mục</button></div>`;
    return `<h1>Cài đặt</h1><h2>Màu giao diện</h2><div class="card themes">${Object.entries(THEMES).map(([k, n]) => `<button data-act="theme" data-id="${k}" data-theme="${k}" aria-pressed="${k === (S.theme || 'olive')}"><i></i>${n}</button>`).join('')}</div><h2>Dữ liệu</h2><div class="card">
    <button class="row" data-act="backup"><span class="t"><span>Sao lưu</span><span class="sub">${S.lastBackup ? 'Lần cuối ' + new Date(S.lastBackup).toLocaleDateString('vi-VN') : 'Chưa sao lưu lần nào'}</span></span></button>
    <button class="row" data-act="restore">Khôi phục từ bản sao lưu</button><button class="row" data-act="csv">Xuất ra Excel (CSV)</button></div>
    <p class="sub" style="margin:8px 4px">${S.tx.length} khoản, chỉ lưu trong máy này. Xoá app là mất dữ liệu, nên hãy sao lưu vào Tệp hoặc iCloud Drive.</p>
    <input type="file" id="file" accept=".json,application/json" hidden>
    <h2>Khoản lặp hằng tháng</h2>${S.rules.length ? `<div class="card">${S.rules.map(r => `<button class="row" data-act="delrule" data-id="${esc(r.id)}">${chip(cat(r.cat).e)}<span class="t"><span>${esc(r.note || cat(r.cat).n)}</span><span class="sub">Ngày ${r.day}, ${fmt(r.amt)} ₫</span></span><span class="over">Dừng</span></button>`).join('')}</div>` : '<p class="sub" style="margin:0 4px">Khi ghi một khoản, bật “Lặp lại hằng tháng” để app tự ghi các tháng sau.</p>'}
    <h2>Danh mục chi</h2>${cats('e')}<h2>Danh mục thu</h2>${cats('i')}`;
  },
};
function render() {
  document.documentElement.dataset.theme = THEMES[S.theme] ? S.theme : 'olive';
  $('#view').innerHTML = V[tab]();
  document.querySelectorAll('#tabs [data-tab]').forEach(b => b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
}

/* ---------- Ghi khoản ---------- */
let D = null; // khoản đang nhập
const sheet = $('#sheet');
const show = html => { sheet.innerHTML = html; if (!sheet.open) sheet.showModal(); };
const evalX = x => (x.match(/[+-]?\d+/g) || []).reduce((a, n) => a + +n, 0);
const showX = x => x.replace(/\d+/g, n => fmt(+n)).replace(/-/g, ' − ').replace(/\+/g, ' + ');
function openTx(t) {
  D = t ? { ...t, x: String(t.amt) } : { type: 'e', cat: '', note: '', date: month === today().slice(0, 7) ? today() : month + '-01', x: '', rep: false };
  drawTx();
}
function drawTx() {
  // Danh mục hay dùng nhất trong 60 khoản gần đây được đưa lên đầu.
  const use = {}; S.tx.slice(-60).forEach(t => use[t.cat] = (use[t.cat] || 0) + 1);
  const cs = S.cats.filter(c => c.type === D.type && (!c.off || c.id === D.cat)).sort((a, b) => (use[b.id] || 0) - (use[a.id] || 0));
  show(`<form><div class="top"><button type="button" data-act="close">Huỷ</button><div class="seg"><button type="button" data-act="type" data-id="e" aria-pressed="${D.type === 'e'}">Chi</button><button type="button" data-act="type" data-id="i" aria-pressed="${D.type === 'i'}">Thu</button></div>${D.id ? '<button type="button" class="over" data-act="del">Xoá</button>' : '<span style="width:52px"></span>'}</div>
  <div class="amt num" id="amt"></div>
  <div class="cats">${cs.map(c => `<button type="button" data-act="cat" data-id="${esc(c.id)}" aria-pressed="${c.id === D.cat}">${chip(c.e)}${esc(c.n)}</button>`).join('')}<button type="button" data-act="addcat"><span class="e plus">${svg(UI.plus)}</span>Thêm mục</button></div>
  <div class="f"><input class="i" type="date" id="date" aria-label="Ngày" value="${esc(D.date)}" required><input class="i" id="note" aria-label="Ghi chú" placeholder="Ghi chú" maxlength="120" autocomplete="off" enterkeyhint="done" value="${esc(D.note)}"></div>
  ${D.id ? '' : `<label class="chk"><input type="checkbox" id="rep" ${D.rep ? 'checked' : ''}>Lặp lại hằng tháng</label>`}
  <div class="keys">${['1', '2', '3', '⌫', '4', '5', '6', '+', '7', '8', '9', '-', '000', '0'].map(k => `<button type="button" data-act="key" data-id="${k}" class="${/\d/.test(k) ? '' : 'op'}" ${k === '⌫' ? 'aria-label="Xoá một số"' : ''}>${k === '-' ? '−' : k}</button>`).join('')}<button class="save">Lưu</button></div></form>`);
  drawAmt();
}
function drawAmt() { $('#amt').innerHTML = `<small>${/\d[+-]/.test(D.x) ? showX(D.x) : ''}</small>${fmt(evalX(D.x))} ₫`; }
function key(k) {
  if (k === '⌫') D.x = D.x.slice(0, -1);
  else if (k === '+' || k === '-') { if (D.x) D.x = D.x.replace(/[+-]$/, '') + k; }
  else {
    const cur = D.x.match(/\d*$/)[0];
    if (cur.length + k.length > 12 || (/^0/.test(k) && !cur)) return;
    D.x += k;
  }
  drawAmt();
}
function saveTx() {
  const amt = evalX(D.x);
  D.note = $('#note').value.trim(); D.date = $('#date').value;
  if (amt <= 0) return toastIn('Hãy nhập số tiền');
  if (!D.cat) return toastIn('Hãy chọn danh mục');
  if (!/^\d{4}-\d\d-\d\d$/.test(D.date)) return toastIn('Hãy chọn ngày');
  const rep = $('#rep')?.checked;
  const t = { id: D.id || uid(), type: D.type, amt, cat: D.cat, note: D.note, date: D.date, ts: D.ts || Date.now() };
  if (D.id) S.tx = S.tx.map(o => o.id === t.id ? t : o); else S.tx.push(t);
  if (rep) { S.rules.push({ id: uid(), type: t.type, amt, cat: t.cat, note: t.note, day: +t.date.slice(8), last: t.date.slice(0, 7) }); }
  save(); sheet.close(); month = t.date.slice(0, 7); q = '';
  let msg = 'Đã lưu';
  if (t.type === 'e') for (const [id, name] of [['total', 'tổng'], [t.cat, cat(t.cat).n]]) {
    const B = S.budgets[id]; if (!B) continue;
    const v = sum(ofMonth(month).filter(o => id === 'total' || o.cat === id), 'e');
    if (v > B) msg = `Đã lưu. Vượt ngân sách ${name} ${fmt(v - B)} ₫`; else if (v >= B * .8) msg = `Đã lưu. Ngân sách ${name} còn ${fmt(B - v)} ₫`;
  }
  toast(msg); if (rep) runRules(); render();
}
// Hộp thoại modal che toast, nên báo lỗi ngay trong khung số tiền.
const toastIn = m => { $('#amt small').innerHTML = `<span class="over">${esc(m)}</span>`; $('#amt').scrollIntoView({ block: 'nearest' }); };

/* ---------- Biểu mẫu nhỏ ---------- */
let onForm = null;
function form(title, body, fn, danger) {
  D = null; onForm = fn;
  show(`<form><div class="top"><button type="button" data-act="close">Huỷ</button><b>${esc(title)}</b><span style="width:52px"></span></div>${body}<button class="primary">Lưu</button>${danger ? `<button type="button" class="danger" data-act="danger">${esc(danger[0])}</button>` : ''}</form>`);
  form.danger = danger?.[1];
}
function catForm(c, type, then) {
  const cur = c?.e || 'dots';
  form(c ? 'Sửa danh mục' : type === 'i' ? 'Thêm mục thu' : 'Thêm mục chi', `<label class="fld">Tên<input class="i" id="cn" maxlength="24" required autocomplete="off" placeholder="Ví dụ: Thú cưng" value="${esc(c?.n || '')}"></label>
  <div class="icons" role="group" aria-label="Biểu tượng">${Object.entries(ICONS).map(([k, v]) => `<label title="${v[0]}"><input type="radio" name="ci" value="${k}" aria-label="${v[0]}" ${k === cur ? 'checked' : ''}>${chip(k)}</label>`).join('')}</div>`, () => {
    const n = $('#cn').value.trim(), e = sheet.querySelector('[name=ci]:checked')?.value || cur; if (!n) return false;
    if (c) Object.assign(c, { n, e }); else S.cats.push({ id: uid(), type, e, n });
    if (then) { save(); then(S.cats.at(-1).id); return false; }
  }, c && ['Xoá danh mục', () => {
    // Mục đã có khoản ghi thì chỉ ẩn đi, để các khoản cũ vẫn giữ đúng tên.
    const used = S.tx.some(t => t.cat === c.id) || S.rules.some(r => r.cat === c.id), at = S.cats.indexOf(c), B = S.budgets[c.id];
    if (used) c.off = true; else S.cats.splice(at, 1);
    delete S.budgets[c.id];
    toast(used ? 'Đã xoá mục. Các khoản cũ vẫn còn trong sổ.' : 'Đã xoá mục', 'Hoàn tác', () => { if (used) delete c.off; else S.cats.splice(at, 0, c); if (B) S.budgets[c.id] = B; save(); render(); });
  }]);
}

/* ---------- Sao lưu ---------- */
async function send(name, text, type) {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; }
    catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 6e4); return true;
}
function checkBackup(o) {
  const id = x => typeof x === 'string' && x.length > 0, amt = n => Number.isSafeInteger(n) && n > 0, type = t => t === 'e' || t === 'i', str = s => typeof s === 'string';
  if (!o || o.v !== 1 || !Array.isArray(o.tx) || !Array.isArray(o.cats) || !Array.isArray(o.rules) || !o.budgets || typeof o.budgets !== 'object') return false;
  return o.tx.every(t => id(t.id) && type(t.type) && amt(t.amt) && id(t.cat) && str(t.note) && /^\d{4}-\d\d-\d\d$/.test(t.date))
    && o.cats.every(c => id(c.id) && type(c.type) && str(c.e) && str(c.n))
    && o.rules.every(r => id(r.id) && type(r.type) && amt(r.amt) && id(r.cat) && str(r.note) && r.day >= 1 && r.day <= 31 && /^\d{4}-(0[1-9]|1[0-2])$/.test(r.last))
    && Object.values(o.budgets).every(n => Number.isSafeInteger(n) && n >= 0);
}
async function restore(file) {
  let o; try { o = JSON.parse(await file.text()); } catch { }
  if (!checkBackup(o)) return toast('Tệp này không phải bản sao lưu hợp lệ');
  if (!confirm(`Bản sao lưu có ${o.tx.length} khoản. Thay toàn bộ ${S.tx.length} khoản đang có trong app?`)) return;
  const old = S; S = upgrade(o); await save(); runRules(); render();
  toast('Đã khôi phục', 'Hoàn tác', () => { S = old; save(); render(); });
}

/* ---------- Sự kiện ---------- */
const A = {
  reload: () => location.reload(),
  // Thêm mục khi đang ghi dở: xong thì quay lại đúng khoản đó.
  addcat: () => { keep(); const d = D; catForm(null, d.type, id => { D = d; D.cat = id; drawTx(); sheet.querySelector('.cats [aria-pressed=true]').scrollIntoView({ block: 'nearest' }); }); },
  theme: id => { S.theme = id; save(); render(); },
  new: () => openTx(), close: () => sheet.close(),
  edit: id => openTx(S.tx.find(t => t.id === id)),
  prev: () => { month = addM(month, -1); render(); }, next: () => { month = addM(month, 1); render(); },
  key, type: id => { keep(); if (D.type !== id) { D.type = id; D.cat = ''; } drawTx(); },
  cat: id => { D.cat = id; sheet.querySelectorAll('.cats [data-id]').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === id)); },
  del: () => { const t = S.tx.find(o => o.id === D.id); S.tx = S.tx.filter(o => o !== t); save(); sheet.close(); render(); toast('Đã xoá', 'Hoàn tác', () => { S.tx.push(t); save(); render(); }); },
  cattx: id => { const l = ofMonth(month).filter(t => t.cat === id && t.type === 'e'); D = null; show(`<form><div class="top"><span style="width:52px"></span><b>${esc(cat(id).n)}, ${monthName(month).toLowerCase()}</b><button type="button" data-act="close">Đóng</button></div><div>${txList(l)}</div></form>`); },
  setbudget: id => form(id === 'total' ? 'Ngân sách tổng' : 'Ngân sách ' + cat(id).n, `<label class="fld">Mức chi mỗi tháng (₫)<input class="i money" id="bm" inputmode="numeric" autocomplete="off" placeholder="0" value="${S.budgets[id] ? fmt(S.budgets[id]) : ''}"></label>`, () => { const n = digits($('#bm').value); if (n) S.budgets[id] = n; else delete S.budgets[id]; }, S.budgets[id] && ['Bỏ ngân sách này', () => { delete S.budgets[id]; }]),
  editcat: id => catForm(S.cats.find(c => c.id === id)), newcat: t => catForm(null, t),
  danger: () => { form.danger(); save(); sheet.close(); render(); },
  delrule: id => { const r = S.rules.find(o => o.id === id); S.rules = S.rules.filter(o => o !== r); save(); render(); toast('Đã dừng lặp. Các khoản đã ghi vẫn còn.', 'Hoàn tác', () => { S.rules.push(r); save(); render(); }); },
  backup: async () => { const at = new Date().toISOString(); if (await send(`so-chi-tieu-${today()}.json`, JSON.stringify({ ...S, lastBackup: at }), 'application/json')) { S.lastBackup = at; save(); render(); } },
  restore: () => $('#file').click(),
  csv: () => { const c = s => `"${String(s).replace(/"/g, '""')}"`; send(`chi-tieu-${today()}.csv`, '\ufeff' + [['Ngày', 'Loại', 'Danh mục', 'Số tiền', 'Ghi chú'].map(c), ...[...S.tx].sort((a, b) => a.date.localeCompare(b.date)).map(t => [t.date, t.type === 'e' ? 'Chi' : 'Thu', c(cat(t.cat).n), t.amt, c(t.note)])].map(r => r.join(',')).join('\r\n'), 'text/csv'); },
};
const keep = () => { D.note = $('#note').value; D.date = $('#date').value; if ($('#rep')) D.rep = $('#rep').checked; };
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) { if (e.target === sheet) sheet.close(); return; }
  if (b.dataset.tab) { tab = b.dataset.tab; q = ''; month = today().slice(0, 7); render(); scrollTo(0, 0); }
  else if (b.dataset.act) A[b.dataset.act](b.dataset.id);
});
document.addEventListener('submit', e => {
  e.preventDefault();
  if (D) saveTx();
  else if (onForm && onForm() !== false) { save(); sheet.close(); render(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'note') { e.preventDefault(); e.target.blur(); } });
document.addEventListener('input', e => {
  if (e.target.id === 'q') { q = e.target.value; $('#list').innerHTML = listHTML(ofMonth(month)); }
  if (e.target.classList.contains('money')) { const n = digits(e.target.value); e.target.value = n ? fmt(n) : ''; }
});
document.addEventListener('change', e => { if (e.target.id === 'file' && e.target.files[0]) { restore(e.target.files[0]); e.target.value = ''; } });
let seen = today(), ready = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !ready) return;
  runRules(); if (seen !== today()) { seen = today(); month = seen.slice(0, 7); } if (!sheet.open) render();
});

const failed = e => {
  $('#tabs').hidden = true;
  $('#view').innerHTML = `<h1>Chưa mở được sổ</h1><section class="card pad"><p>${esc(standalone() ? 'iPhone chưa cho app đọc dữ liệu. Các khoản đã ghi không bị xoá.' : 'Safari đang không cho trang này lưu dữ liệu.')}</p>
  <ol><li>Vào Cài đặt của iPhone, Ứng dụng, Safari, Nâng cao, rồi tắt “Chặn tất cả cookie”.</li><li>Nếu đang ở tab Riêng tư, mở địa chỉ này trong tab thường.</li><li>Bấm Thử lại. Vẫn lỗi thì khởi động lại iPhone.</li></ol>
  <button class="primary" data-act="reload" style="width:100%">Thử lại</button></section><p class="sub" style="margin:12px 4px">Mã lỗi: ${esc(e?.name || 'Không rõ')}${e?.message ? ', ' + esc(e.message) : ''}</p>`;
};
(async () => {
  document.querySelectorAll('#tabs [data-icon]').forEach(b => b.insertAdjacentHTML('afterbegin', svg(UI[b.dataset.icon])));
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  $('#view').innerHTML = '<p class="empty">Đang mở sổ…</p>';
  try { S = upgrade((await kvGet('state')) || S); } catch (e) { return failed(e); }
  ready = true; runRules(); render();
  navigator.storage?.persist?.();
})();

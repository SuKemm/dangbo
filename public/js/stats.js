// ==========================================================
// stats.js — Thống kê kiểm điểm: tính số liệu và vẽ biểu đồ thanh
// (không dùng thư viện, chỉ dùng HTML/CSS nên đổi màu theo chế độ sáng/tối)
// ==========================================================

const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
const pct = (n, t) => (t ? Math.round((n / t) * 100) : 0);

// Trạng thái của một người trong kỳ: chua (chưa nộp), cho (chờ nhận xét), xong (đã xếp loại)
const trangThai = x => (!x.kd || x.kd.trangThai !== "daNop" ? "chua" : x.kd.xepLoai ? "xong" : "cho");

// ds: danh sách người kèm bài kiểm điểm (x.kd); XEP: các mức xếp loại
export function tongHop(ds, XEP) {
  const d = { tong: ds.length, chua: 0, cho: 0, xong: 0 };
  const cb = new Map(), xl = new Map(XEP.map(k => [k, 0]));
  let khac = 0;
  ds.forEach(x => {
    const t = trangThai(x);
    d[t]++;
    const ten = x.chiBo || "(Chưa có chi bộ)";
    if (!cb.has(ten)) cb.set(ten, { ten, tong: 0, chua: 0, cho: 0, xong: 0 });
    const c = cb.get(ten); c.tong++; c[t]++;
    if (t === "xong") { if (xl.has(x.kd.xepLoai)) xl.set(x.kd.xepLoai, xl.get(x.kd.xepLoai) + 1); else khac++; }
  });
  const xepLoai = [...xl].map(([ten, n]) => ({ ten, n }));
  if (khac) xepLoai.push({ ten: "Mức khác", n: khac });
  return { ...d, daNop: d.cho + d.xong, theoChiBo: [...cb.values()].sort((a, b) => a.ten.localeCompare(b.ten, "vi")), xepLoai };
}

// Thanh nhiều đoạn: parts = [{ n, cls, nhan }]
function thanh(parts) {
  const t = parts.reduce((s, p) => s + p.n, 0) || 1, bar = el("div", null, "st-bar");
  bar.setAttribute("role", "img");
  bar.setAttribute("aria-label", parts.map(p => p.nhan + ": " + p.n).join(", "));
  parts.forEach(p => {
    if (!p.n) return;
    const s = el("span", null, "st-seg " + p.cls);
    s.style.width = (p.n / t * 100) + "%"; s.title = p.nhan + ": " + p.n;
    bar.appendChild(s);
  });
  return bar;
}

function dong(nhan, bar, ghi) {
  const r = el("div", null, "st-row");
  r.append(el("div", nhan, "st-ten"), bar, el("div", ghi, "st-ghi"));
  return r;
}

export function veThongKe(d, body) {
  body.textContent = "";
  if (!d.tong) { body.appendChild(el("p", "Kỳ này chưa có ai trong phạm vi bạn được xem.", "sub")); return; }

  const cards = el("div", null, "st-cards");
  [["Tổng số người", d.tong], ["Đã nộp", d.daNop + " (" + pct(d.daNop, d.tong) + "%)"], ["Chờ nhận xét", d.cho], ["Đã xếp loại", d.xong], ["Chưa nộp", d.chua]]
    .forEach(([nhan, v]) => { const c = el("div", null, "st-card"); c.append(el("div", String(v), "st-num"), el("div", nhan, "st-lbl")); cards.appendChild(c); });
  body.appendChild(cards);

  // Tiến độ theo chi bộ
  body.appendChild(el("h3", "Tiến độ theo chi bộ", "st-h"));
  const leg = el("div", null, "st-legend");
  [["st-xong", "Đã xếp loại"], ["st-cho", "Chờ nhận xét"], ["st-chua", "Chưa nộp"]].forEach(([c, t]) => {
    const i = el("span"); i.append(el("i", null, "st-dot " + c), t); leg.appendChild(i);
  });
  body.appendChild(leg);
  d.theoChiBo.forEach(c => body.appendChild(dong(c.ten,
    thanh([{ n: c.xong, cls: "st-xong", nhan: "Đã xếp loại" }, { n: c.cho, cls: "st-cho", nhan: "Chờ nhận xét" }, { n: c.chua, cls: "st-chua", nhan: "Chưa nộp" }]),
    c.xong + " · " + c.cho + " · " + c.chua + "  (" + c.tong + " người)")));

  // Kết quả xếp loại (tính trên số bài đã xếp loại)
  body.appendChild(el("h3", "Kết quả xếp loại", "st-h"));
  if (!d.xong) { body.appendChild(el("p", "Chưa có bài nào được xếp loại.", "sub")); return; }
  d.xepLoai.forEach(x => body.appendChild(dong(x.ten, barTyLe(x.n, d.xong, x.ten), x.n + " người (" + pct(x.n, d.xong) + "%)")));
}

// Thanh tỉ lệ: phần màu chiếm n/tong chiều rộng, phần còn lại để trống
function barTyLe(n, tong, nhan) {
  const bar = el("div", null, "st-bar"), s = el("span", null, "st-seg st-xong");
  bar.setAttribute("role", "img"); bar.setAttribute("aria-label", nhan + ": " + n + "/" + tong);
  s.style.width = (n / tong * 100) + "%"; bar.appendChild(s);
  return bar;
}

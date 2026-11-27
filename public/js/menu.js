// ==========================================================
// menu.js — Thanh menu và chuyển trang (mỗi mục một trang riêng)
// Trang được chọn qua phần # trên địa chỉ, ví dụ ...web.app/#thong-bao
// ==========================================================

const MAC_DINH = "thong-tin";

// Các trang và quyền được xem (null = ai đăng nhập cũng xem được)
const TRANG = {
  "thong-tin": null,
  "thong-bao": null,
  "hinh-anh": null,
  "tai-lieu": null,
  "ky": null,
  "duyet": ["admin", "bithu", "chiuy"],
  "thong-ke": ["admin", "bithu", "chiuy"],
  "danh-sach": ["admin", "bithu"],
  "them": ["admin", "bithu"],
  "excel": ["admin"],
  "gui-thong-bao": ["admin", "bithu"],
  "tao-ky": ["admin"],
  "nhat-ky": ["admin"],
};

let vai = null; // quyền của người đang đăng nhập

const $$ = (sel, goc = document) => [...goc.querySelectorAll(sel)];
const nav = document.getElementById("nav");
const burger = document.getElementById("navToggle");

function choPhep(ten) {
  if (!(ten in TRANG)) return false;
  const ds = TRANG[ten];
  return !ds || (vai !== null && ds.includes(vai));
}

function dongTatCa() {
  $$(".nav-item.open").forEach(i => {
    i.classList.remove("open");
    const b = i.querySelector(":scope > button.nav-top");
    if (b) b.setAttribute("aria-expanded", "false");
  });
  nav.classList.remove("nav-open");
  burger.setAttribute("aria-expanded", "false");
}

// Hiện đúng trang theo địa chỉ, đánh dấu mục menu đang xem
function route() {
  if (vai === null) return;
  let ten = "";
  try { ten = decodeURIComponent(location.hash.slice(1)); } catch (e) { /* địa chỉ lỗi thì về mặc định */ }
  if (!choPhep(ten)) {
    ten = MAC_DINH;
    history.replaceState(null, "", "#" + ten);
  }
  $$("[data-trang]").forEach(s => s.classList.toggle("trang-hien", s.dataset.trang === ten));
  $$(".nav-item").forEach(i => i.classList.remove("active"));
  $$("[data-trang-link]").forEach(a => {
    const dang = a.dataset.trangLink === ten;
    if (dang) { a.setAttribute("aria-current", "page"); a.closest(".nav-item").classList.add("active"); }
    else a.removeAttribute("aria-current");
  });
  dongTatCa();
  window.scrollTo(0, 0);
}

// app.js gọi hàm này khi đăng nhập (role) và khi đăng xuất (null)
export function capNhatQuyen(role) {
  vai = role || null;
  $$("[data-quyen]").forEach(e => {
    const ds = e.dataset.quyen.split(",");
    e.classList.toggle("hidden", !(vai && ds.includes(vai)));
  });
  if (vai) route();
  else { dongTatCa(); history.replaceState(null, "", location.pathname + location.search); }
}

// ----- Sự kiện -----
window.addEventListener("hashchange", route);

// Bấm mục có menu xổ: mở hoặc đóng
$$(".nav-top.has-sub").forEach(b => b.addEventListener("click", () => {
  const item = b.closest(".nav-item"), mo = !item.classList.contains("open");
  $$(".nav-item.open").forEach(i => { i.classList.remove("open"); i.querySelector(":scope > button.nav-top").setAttribute("aria-expanded", "false"); });
  if (mo) { item.classList.add("open"); b.setAttribute("aria-expanded", "true"); }
}));

// Trên máy có chuột: rời chuột thì đóng menu đã bấm mở
$$(".nav-item").forEach(i => i.addEventListener("mouseleave", () => {
  if (matchMedia("(hover: hover)").matches && i.classList.contains("open")) {
    i.classList.remove("open");
    const b = i.querySelector(":scope > button.nav-top");
    if (b) b.setAttribute("aria-expanded", "false");
  }
}));

burger.addEventListener("click", () => {
  const mo = !nav.classList.contains("nav-open");
  nav.classList.toggle("nav-open", mo);
  burger.setAttribute("aria-expanded", String(mo));
});

// Chọn một trang hoặc một nút trong menu thì đóng menu
nav.addEventListener("click", e => { if (e.target.closest(".nav-panel a, .nav-panel .nav-btn, .nav-link, .nav-brand")) dongTatCa(); });
document.addEventListener("click", e => { if (!e.target.closest(".nav")) dongTatCa(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") dongTatCa(); });

// Huy hiệu số thông báo mới: lấy số từ dòng "(n mới)" mà app.js đã ghi ở trang Thông báo
const tb = document.getElementById("tbCount"), badge = document.getElementById("navTbCount");
if (tb && badge) {
  new MutationObserver(() => {
    const n = (tb.textContent.match(/\d+/) || [""])[0];
    badge.textContent = n; badge.classList.toggle("hidden", !n);
  }).observe(tb, { childList: true, characterData: true, subtree: true });
}

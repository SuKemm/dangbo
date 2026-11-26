// ==========================================================
// gallery.js — Trang "Hình ảnh": lưới ảnh, lọc theo nhóm, xem ảnh lớn
// Danh sách ảnh nằm ở hinh-anh-data.js
// ==========================================================
import { HINH_ANH } from "./hinh-anh-data.js?v=6";

const THU_MUC = "img/hinh-anh/";
const TAT_CA = "Tất cả";
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

const grid = $("gGrid"), loc = $("gFilter"), trong = $("gEmpty");
const lb = $("lb"), lbImg = $("lbImg"), lbCap = $("lbCap");

let nhomDangChon = TAT_CA, dsHien = [], viTri = 0, nutMo = null;

function veNutLoc() {
  const cacNhom = [TAT_CA, ...new Set(HINH_ANH.map(x => x.nhom).filter(Boolean))];
  loc.textContent = "";
  if (cacNhom.length <= 2) return; // chỉ có một nhóm thì không cần nút lọc
  cacNhom.forEach(ten => {
    const b = el("button", "chip", ten);
    b.type = "button";
    b.setAttribute("aria-pressed", String(ten === nhomDangChon));
    b.addEventListener("click", () => { nhomDangChon = ten; veNutLoc(); veLuoi(); });
    loc.appendChild(b);
  });
}

function veLuoi() {
  dsHien = HINH_ANH.filter(x => nhomDangChon === TAT_CA || x.nhom === nhomDangChon);
  grid.textContent = "";
  trong.classList.toggle("hidden", dsHien.length > 0);
  dsHien.forEach((x, i) => {
    const a = el("a", "g-item");
    a.href = THU_MUC + x.file;
    const img = el("img");
    img.src = THU_MUC + x.file; img.alt = x.tieuDe; img.loading = "lazy";
    img.addEventListener("error", () => {
      img.replaceWith(el("div", "g-thieu", "Không tìm thấy file: " + x.file));
      a.classList.add("g-loi");
    });
    const cap = el("figcaption");
    cap.append(el("b", null, x.tieuDe));
    if (x.nhom) cap.append(el("span", "g-nhom", x.nhom));
    const fig = el("figure"); fig.append(img, cap); a.appendChild(fig);
    a.addEventListener("click", e => { if (a.classList.contains("g-loi")) return; e.preventDefault(); nutMo = a; moAnh(i); });
    grid.appendChild(a);
  });
}

// ----- Xem ảnh lớn -----
function moAnh(i) {
  viTri = (i + dsHien.length) % dsHien.length;
  const x = dsHien[viTri];
  lbImg.src = THU_MUC + x.file; lbImg.alt = x.tieuDe;
  lbCap.textContent = "";
  lbCap.append(el("b", null, x.tieuDe));
  if (x.moTa) lbCap.append(el("div", null, x.moTa));
  if (x.nguon) lbCap.append(el("div", "lb-nguon", "Nguồn: " + x.nguon));
  const nhieu = dsHien.length > 1;
  $("lbPrev").classList.toggle("hidden", !nhieu); $("lbNext").classList.toggle("hidden", !nhieu);
  lb.classList.remove("hidden");
  document.body.style.overflow = "hidden";
  $("lbClose").focus();
}

function dongAnh() {
  lb.classList.add("hidden");
  lbImg.removeAttribute("src");
  document.body.style.overflow = "";
  if (nutMo) nutMo.focus();
}

$("lbClose").addEventListener("click", dongAnh);
$("lbPrev").addEventListener("click", () => moAnh(viTri - 1));
$("lbNext").addEventListener("click", () => moAnh(viTri + 1));
lb.addEventListener("click", e => { if (e.target === lb) dongAnh(); });
document.addEventListener("keydown", e => {
  if (lb.classList.contains("hidden")) return;
  if (e.key === "Escape") dongAnh();
  else if (e.key === "ArrowLeft" && dsHien.length > 1) moAnh(viTri - 1);
  else if (e.key === "ArrowRight" && dsHien.length > 1) moAnh(viTri + 1);
});

veNutLoc();
veLuoi();

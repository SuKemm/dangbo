// ==========================================================
// docs.js — Trang "Tài liệu": tìm kiếm, lọc theo nhóm, mở hoặc tải tệp
// Danh sách tài liệu nằm ở tai-lieu-data.js
// ==========================================================
import { TAI_LIEU } from "./tai-lieu-data.js?v=8";
import { boDau } from "./util.js?v=8";

const THU_MUC = "tai-lieu/";
const TAT_CA = "Tất cả";
const $ = id => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };

const list = $("tlList"), loc = $("tlLoc"), tim = $("tlTim"), trong = $("tlEmpty");
let nhomChon = TAT_CA;

function veNutLoc() {
  const cacNhom = [TAT_CA, ...new Set(TAI_LIEU.map(x => x.nhom).filter(Boolean))];
  loc.textContent = "";
  if (cacNhom.length <= 2) return;
  cacNhom.forEach(ten => {
    const b = el("button", ten, "chip");
    b.type = "button"; b.setAttribute("aria-pressed", String(ten === nhomChon));
    b.addEventListener("click", () => { nhomChon = ten; veNutLoc(); veDs(); });
    loc.appendChild(b);
  });
}

function veDs() {
  const q = boDau(tim.value.trim());
  const ds = TAI_LIEU.filter(x => (nhomChon === TAT_CA || x.nhom === nhomChon) && (!q || boDau(x.tieuDe + " " + (x.moTa || "")).includes(q)));
  list.textContent = "";
  trong.classList.toggle("hidden", ds.length > 0);
  trong.textContent = TAI_LIEU.length ? "Không tìm thấy tài liệu phù hợp." : "Chưa có tài liệu nào.";

  // Gom theo nhóm (giữ thứ tự xuất hiện)
  const nhom = new Map();
  ds.forEach(x => { const k = x.nhom || "Khác"; if (!nhom.has(k)) nhom.set(k, []); nhom.get(k).push(x); });
  nhom.forEach((items, ten) => {
    if (nhom.size > 1) list.appendChild(el("h3", ten, "tl-h"));
    items.forEach(x => {
      const a = el("a", null, "tl-item");
      a.href = encodeURI(THU_MUC + x.file); a.target = "_blank"; a.rel = "noopener";
      const ext = (x.file.split(".").pop() || "").toUpperCase().slice(0, 4);
      const info = el("div");
      info.appendChild(el("b", x.tieuDe));
      if (x.moTa) info.appendChild(el("div", x.moTa));
      const meta = [x.ngay, ext].filter(Boolean).join(" · ");
      if (meta) info.appendChild(el("div", meta, "tl-meta"));
      a.append(el("span", ext || "FILE", "tl-ext"), info);
      list.appendChild(a);
    });
  });
}

tim.addEventListener("input", veDs);
veNutLoc();
veDs();

// ==========================================================
// print.js — In bản kiểm điểm (dùng hộp thoại in của trình duyệt,
// chọn "Lưu thành PDF" nếu muốn lấy file PDF)
// Định dạng bản in nằm ở css/print.css
// ==========================================================

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// Tên đảng bộ cấp trên, in ở đầu bản kiểm điểm (sửa tại đây nếu đổi đơn vị)
const DON_VI = "ĐẢNG BỘ PHƯỜNG TRƯƠNG QUANG TRỌNG";

// "TDP Trà Giang" -> "CHI BỘ TDP TRÀ GIANG"
function tenChiBo(chiBo) {
  const t = (chiBo || "").trim();
  if (!t) return "CHI BỘ ………………";
  return (/^chi bộ/i.test(t) ? t : "Chi bộ " + t).toUpperCase();
}

// Một mục nội dung: tiêu đề đậm + đoạn văn giữ nguyên xuống dòng
function muc(tieuDe, noiDung) {
  const s = el("div", "ib-sec");
  s.append(el("div", "ib-h", tieuDe), el("div", "ib-p", noiDung && noiDung.trim() ? noiDung.trim() : "(Không có)"));
  return s;
}

// o: { chiBo, hoTen, chucVu, kyTen, uuDiem, hanChe, phuongHuong, nhanXet, xepLoai, nguoiNhanXet }
export function inBaiKiemDiem(o) {
  const root = document.getElementById("inBai");
  root.textContent = "";

  const dau = el("div", "ib-head");
  const trai = el("div", "ib-col");
  trai.append(el("div", "ib-n", DON_VI), el("div", "ib-b", tenChiBo(o.chiBo)));
  const phai = el("div", "ib-col");
  phai.append(el("div", "ib-b", "ĐẢNG CỘNG SẢN VIỆT NAM"), el("div", "ib-i", "………, ngày …… tháng …… năm ……"));
  dau.append(trai, phai);

  const tieuDe = el("div", "ib-title", "BẢN KIỂM ĐIỂM ĐẢNG VIÊN");
  const ky = el("div", "ib-sub", "Kỳ kiểm điểm: " + (o.kyTen || ""));

  const thongTin = el("div", "ib-info");
  [["Họ và tên", o.hoTen], ["Chức vụ", o.chucVu || "………………"], ["Sinh hoạt tại", (o.chiBo || "………………")]].forEach(([k, v]) => {
    const d = el("div"); d.append(el("span", null, k + ": "), el("b", null, v || "")); thongTin.appendChild(d);
  });

  root.append(dau, tieuDe, ky, thongTin,
    muc("I. Ưu điểm, kết quả công tác", o.uuDiem),
    muc("II. Hạn chế, khuyết điểm", o.hanChe),
    muc("III. Phương hướng khắc phục", o.phuongHuong));

  if (o.xepLoai || (o.nhanXet && o.nhanXet.trim())) {
    const s = el("div", "ib-sec");
    s.appendChild(el("div", "ib-h", "IV. Nhận xét của chi bộ"));
    if (o.xepLoai) { const x = el("div", "ib-p"); x.append("Xếp loại: ", el("b", null, o.xepLoai)); s.appendChild(x); }
    if (o.nhanXet && o.nhanXet.trim()) s.appendChild(el("div", "ib-p", o.nhanXet.trim()));
    root.appendChild(s);
  }

  const ky2 = el("div", "ib-sign");
  const a = el("div", "ib-col"), b = el("div", "ib-col");
  a.append(el("div", "ib-b", "NGƯỜI KIỂM ĐIỂM"), el("div", "ib-i", "(Ký, ghi rõ họ tên)"), el("div", "ib-gap"), el("div", "ib-b", o.hoTen || ""));
  b.append(el("div", "ib-b", "CHI ỦY / BÍ THƯ CHI BỘ"), el("div", "ib-i", "(Ký, ghi rõ họ tên)"), el("div", "ib-gap"), el("div", "ib-b", o.nguoiNhanXet || ""));
  ky2.append(a, b);
  root.appendChild(ky2);

  // Tên file PDF mặc định lấy từ tiêu đề trang
  const tieuDeCu = document.title;
  document.title = ("Kiểm điểm - " + (o.hoTen || "") + " - " + (o.kyTen || "")).replace(/[\\/:*?"<>|]/g, "-");
  window.addEventListener("afterprint", () => { document.title = tieuDeCu; root.textContent = ""; }, { once: true });
  window.print();
}

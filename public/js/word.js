// ==========================================================
// word.js — Xuất bản kiểm điểm ra file Word (.docx)
// Bố cục giống bản in trong print.js (khổ A4, Times New Roman 14pt,
// lề trái 30mm, các lề còn lại 15–20mm). Nếu đơn vị có mẫu riêng thì sửa
// ở hàm taoTaiLieuWord bên dưới.
// Thư viện docx (~800 KB) chỉ được tải khi bấm "Tải Word" lần đầu,
// nên không làm chậm lúc đăng nhập.
// ==========================================================

const DOCX_URL = "https://cdn.jsdelivr.net/npm/docx@9.5.0/dist/index.iife.js";
let dangNap = null;

function napDocx() {
  if (window.docx) return Promise.resolve(window.docx);
  if (!dangNap) {
    dangNap = new Promise((xong, loi) => {
      const s = document.createElement("script");
      s.src = DOCX_URL;
      s.onload = () => (window.docx ? xong(window.docx) : loi(new Error("Thư viện tạo Word không hoạt động.")));
      s.onerror = () => { dangNap = null; loi(new Error("Không tải được thư viện tạo Word. Hãy kiểm tra mạng rồi thử lại.")); };
      document.head.appendChild(s);
    });
  }
  return dangNap;
}

// Tên đảng bộ cấp trên, in ở đầu bản kiểm điểm (giữ giống print.js)
const DON_VI = "ĐẢNG BỘ PHƯỜNG TRƯƠNG QUANG TRỌNG";

// "TDP Trà Giang" -> "CHI BỘ TDP TRÀ GIANG"
function tenChiBo(chiBo) {
  const t = (chiBo || "").trim();
  if (!t) return "CHI BỘ ………………";
  return (/^chi bộ/i.test(t) ? t : "Chi bộ " + t).toUpperCase();
}

// o: { chiBo, hoTen, chucVu, kyTen, uuDiem, hanChe, phuongHuong, nhanXet, xepLoai, nguoiNhanXet }
// d: thư viện docx. Tách riêng để có thể kiểm thử ngoài trình duyệt.
export function taoTaiLieuWord(d, o) {
  const { Document, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, BorderStyle } = d;
  const FONT = "Times New Roman", CO = 28; // 14pt tính bằng nửa điểm
  const GIAN_DONG = 348;                    // giãn dòng 1,45 như bản in

  const chu = (text, tuyChon = {}) => new TextRun({ text, font: FONT, size: tuyChon.size || CO, bold: !!tuyChon.dam, italics: !!tuyChon.nghieng });
  const dong = (text, tuyChon = {}) => new Paragraph({
    alignment: tuyChon.can || AlignmentType.LEFT,
    spacing: { before: tuyChon.truoc || 0, after: tuyChon.sau || 0, line: GIAN_DONG },
    keepNext: !!tuyChon.giuVoiDong,
    children: [chu(text, tuyChon)],
  });
  const giua = AlignmentType.CENTER;

  // Nội dung nhiều dòng: mỗi dòng là một đoạn, căn đều hai bên
  const doan = (noiDung) => {
    const t = noiDung && noiDung.trim() ? noiDung.trim() : "(Không có)";
    return t.split(/\r?\n/).map((l) => dong(l, { can: AlignmentType.JUSTIFIED }));
  };
  const muc = (tieuDe, noiDung) => [dong(tieuDe, { dam: true, truoc: 200, giuVoiDong: true }), ...doan(noiDung)];

  const khong = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
  const khongVien = { top: khong, bottom: khong, left: khong, right: khong };
  const bang = (cotTrai, cotPhai, truoc) => new Table({
    width: { size: 9355, type: WidthType.DXA },
    columnWidths: [4677, 4678],
    borders: { ...khongVien, insideHorizontal: khong, insideVertical: khong },
    rows: [new TableRow({
      cantSplit: true,
      children: [cotTrai, cotPhai].map((noiDung) => new TableCell({
        width: { size: 4677, type: WidthType.DXA }, borders: khongVien, children: noiDung,
      })),
    })],
  });

  const children = [];

  // Đầu trang: chi bộ bên trái, Đảng Cộng sản Việt Nam bên phải
  children.push(bang(
    [dong(DON_VI, { can: giua }), dong(tenChiBo(o.chiBo), { dam: true, can: giua })],
    [dong("ĐẢNG CỘNG SẢN VIỆT NAM", { dam: true, can: giua }), dong("………, ngày …… tháng …… năm ……", { nghieng: true, can: giua })]
  ));

  children.push(dong("BẢN KIỂM ĐIỂM ĐẢNG VIÊN", { dam: true, size: 34, can: giua, truoc: 440 }));
  children.push(dong("Kỳ kiểm điểm: " + (o.kyTen || ""), { can: giua, sau: 280 }));

  // Thông tin người kiểm điểm
  [["Họ và tên", o.hoTen], ["Chức vụ", o.chucVu || "………………"], ["Sinh hoạt tại", o.chiBo || "………………"]].forEach(([k, v]) => {
    children.push(new Paragraph({ spacing: { line: GIAN_DONG }, children: [chu(k + ": "), chu(v || "", { dam: true })] }));
  });

  children.push(...muc("I. Ưu điểm, kết quả công tác", o.uuDiem));
  children.push(...muc("II. Hạn chế, khuyết điểm", o.hanChe));
  children.push(...muc("III. Phương hướng khắc phục", o.phuongHuong));

  if (o.xepLoai || (o.nhanXet && o.nhanXet.trim())) {
    children.push(dong("IV. Nhận xét của chi bộ", { dam: true, truoc: 200, giuVoiDong: true }));
    if (o.xepLoai) children.push(new Paragraph({ spacing: { line: GIAN_DONG }, children: [chu("Xếp loại: "), chu(o.xepLoai, { dam: true })] }));
    if (o.nhanXet && o.nhanXet.trim()) children.push(...doan(o.nhanXet));
  }

  // Chữ ký: khoảng trống 70pt để ký tay
  const ky = (chucDanh, ten) => [
    dong(chucDanh, { dam: true, can: giua, truoc: 520 }),
    dong("(Ký, ghi rõ họ tên)", { nghieng: true, can: giua }),
    new Paragraph({ spacing: { before: 1400 }, children: [] }),
    dong(ten || "", { dam: true, can: giua }),
  ];
  children.push(bang(ky("NGƯỜI KIỂM ĐIỂM", o.hoTen), ky("CHI ỦY / BÍ THƯ CHI BỘ", o.nguoiNhanXet)));

  return new Document({
    creator: "Kiểm điểm đảng viên",
    title: "Bản kiểm điểm - " + (o.hoTen || ""),
    styles: { default: { document: { run: { font: FONT, size: CO } } } },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1701, right: 850 } } },
      children,
    }],
  });
}

export async function xuatWord(o) {
  const d = await napDocx();
  const blob = await d.Packer.toBlob(taoTaiLieuWord(d, o));
  const ten = ("Kiểm điểm - " + (o.hoTen || "") + " - " + (o.kyTen || "")).replace(/[\\/:*?"<>|]/g, "-") + ".docx";
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = ten;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

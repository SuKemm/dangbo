// ==========================================================
// tai-lieu-data.js — DANH SÁCH TÀI LIỆU CỦA TRANG "TÀI LIỆU"
// Muốn thêm tài liệu: (1) chép file vào thư mục public/tai-lieu/
//                     (2) thêm một khối vào danh sách bên dưới, rồi deploy lại.
//
// Các trường:
//   file   : tên file trong tai-lieu/ (đúng từng chữ, phân biệt hoa thường)
//   tieuDe : tên hiển thị
//   nhom   : nhóm (cùng tên nhóm thì xếp chung), ví dụ "Nghị quyết", "Mẫu biểu", "Hướng dẫn"
//   moTa   : (không bắt buộc) mô tả ngắn
//   ngay   : (không bắt buộc) ngày ban hành, ví dụ "27/11/2026"
//
// LƯU Ý: mọi file trong public/ ai biết đường dẫn đều tải được, KHÔNG cần đăng nhập.
// Vì vậy chỉ đặt ở đây những tài liệu được phép phổ biến rộng, không đặt tài liệu mật.
// ==========================================================

export const TAI_LIEU = [
  // ----- Mẫu để thêm tài liệu (bỏ hai dấu // ở đầu mỗi dòng rồi sửa lại) -----
  // {
  //   file: "mau-kiem-diem.docx",
  //   tieuDe: "Mẫu bản kiểm điểm đảng viên",
  //   nhom: "Mẫu biểu",
  //   moTa: "Mẫu dùng cho kiểm điểm hằng năm.",
  //   ngay: "27/11/2026",
  // },
];

// ==========================================================
// hinh-anh-data.js — DANH SÁCH ẢNH CỦA TRANG "HÌNH ẢNH"
// Muốn thêm ảnh: (1) chép file ảnh vào thư mục public/img/hinh-anh/
//                (2) thêm một dòng vào danh sách bên dưới, rồi deploy lại.
//
// Các trường:
//   file   : tên file trong img/hinh-anh/ (đúng từng chữ, phân biệt hoa thường)
//   tieuDe : tiêu đề hiện dưới ảnh
//   nhom   : nhóm để lọc (ảnh cùng tên nhóm sẽ xếp chung một nút lọc)
//   moTa   : (không bắt buộc) mô tả ngắn, hiện khi bấm xem ảnh lớn
//   nguon  : (không bắt buộc) nguồn / tác giả ảnh, nên ghi để tôn trọng bản quyền
//
// Gợi ý các nhóm: "Biểu tượng", "Chủ tịch Hồ Chí Minh", "Di tích lịch sử",
//                 "Đại hội Đảng", "Hoạt động của Đảng bộ"
// ==========================================================

export const HINH_ANH = [
  {
    file: "quoc-ky.svg",
    tieuDe: "Quốc kỳ nước Cộng hòa xã hội chủ nghĩa Việt Nam",
    nhom: "Biểu tượng",
    moTa: "Nền đỏ, giữa có ngôi sao vàng năm cánh.",
  },

  // ----- Mẫu để thêm ảnh khác (bỏ hai dấu // ở đầu mỗi dòng rồi sửa lại) -----
  // {
  //   file: "ten-file.jpg",
  //   tieuDe: "Tiêu đề ảnh",
  //   nhom: "Hoạt động của Đảng bộ",
  //   moTa: "Mô tả ngắn.",
  //   nguon: "Nguồn hoặc tác giả",
  // },
];

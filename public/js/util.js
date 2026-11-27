// util.js — hàm dùng chung

// Bỏ dấu tiếng Việt và đổi về chữ thường, để tìm kiếm gõ có dấu hay không dấu đều ra
// "Đỗ Đức Trung Kiên" -> "do duc trung kien"
export function boDau(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "d").toLowerCase();
}

const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { randomInt } = require("crypto");

initializeApp();

const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
const genPass = (n = 10) => Array.from({ length: n }, () => CHARS[randomInt(CHARS.length)]).join("");

exports.datLaiMatKhau = onCall({ region: "asia-southeast1", maxInstances: 5 }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Cần đăng nhập.");
  const db = getFirestore();

  // Chỉ quản trị mới được gọi
  const me = await db.doc(`dangVien/${request.auth.uid}`).get();
  if (!me.exists || me.data().role !== "admin") {
    throw new HttpsError("permission-denied", "Chỉ quản trị mới được đặt lại mật khẩu.");
  }

  const uid = request.data && request.data.uid;
  if (typeof uid !== "string" || !uid || uid.length > 128) {
    throw new HttpsError("invalid-argument", "Thiếu mã đảng viên.");
  }
  const target = await db.doc(`dangVien/${uid}`).get();
  if (!target.exists) throw new HttpsError("not-found", "Không tìm thấy đảng viên.");

  const pw = genPass();
  await getAuth().updateUser(uid, { password: pw });
  await getAuth().revokeRefreshTokens(uid); // đăng xuất các phiên đang mở
  await db.doc(`dangVien/${uid}`).update({ batBuocDoiMk: true });
  await db.collection("nhatKy").add({
    hanhDong: "datLaiMatKhau",
    nguoiThucHien: request.auth.uid,
    doiTuong: uid,
    thoiGian: FieldValue.serverTimestamp(),
  });

  return { matKhau: pw, hoTen: target.data().hoTen };
});
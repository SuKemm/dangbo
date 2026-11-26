const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { randomInt } = require("crypto");

initializeApp();

const OPT = { region: "asia-southeast1", maxInstances: 5 };
const ROLES = ["admin", "chiuy", "dangvien"];
const CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
const genPass = (n = 10) => Array.from({ length: n }, () => CHARS[randomInt(CHARS.length)]).join("");
const toEmail = (cccd) => cccd + "@tragiang.local";

// ===== Hàm dùng chung =====

// Chỉ quản trị mới được gọi. Trả về db để dùng tiếp.
async function canQuanTri(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Cần đăng nhập.");
  const db = getFirestore();
  const me = await db.doc(`dangVien/${request.auth.uid}`).get();
  if (!me.exists || me.data().role !== "admin") {
    throw new HttpsError("permission-denied", "Chỉ quản trị mới được thực hiện thao tác này.");
  }
  return db;
}

function text(v, max, ten, batBuoc = false) {
  const s = typeof v === "string" ? v.trim() : "";
  if (batBuoc && !s) throw new HttpsError("invalid-argument", `Thiếu ${ten}.`);
  if (s.length > max) throw new HttpsError("invalid-argument", `${ten} quá dài.`);
  return s;
}

function layUid(data) {
  const uid = data && data.uid;
  if (typeof uid !== "string" || !uid || uid.length > 128) {
    throw new HttpsError("invalid-argument", "Thiếu mã đảng viên.");
  }
  return uid;
}

async function ghiNhatKy(db, hanhDong, nguoiThucHien, doiTuong, chiTiet) {
  await db.collection("nhatKy").add({
    hanhDong,
    nguoiThucHien,
    doiTuong,
    chiTiet: chiTiet || null,
    thoiGian: FieldValue.serverTimestamp(),
  });
}

// Đếm quản trị hiện có, để không xóa hoặc hạ quyền người quản trị cuối cùng
async function demQuanTri(db) {
  const s = await db.collection("dangVien").where("role", "==", "admin").get();
  return s.size;
}

// ===== Đặt lại mật khẩu =====
exports.datLaiMatKhau = onCall(OPT, async (request) => {
  const db = await canQuanTri(request);
  const uid = layUid(request.data);
  const target = await db.doc(`dangVien/${uid}`).get();
  if (!target.exists) throw new HttpsError("not-found", "Không tìm thấy đảng viên.");

  const pw = genPass();
  // Đặt cờ bắt buộc đổi mật khẩu TRƯỚC, để nếu bước sau lỗi thì không có mật khẩu tạm nào thoát khỏi diện phải đổi
  await db.doc(`dangVien/${uid}`).update({ batBuocDoiMk: true });
  await getAuth().updateUser(uid, { password: pw });
  await getAuth().revokeRefreshTokens(uid); // đăng xuất các phiên đang mở
  await ghiNhatKy(db, "datLaiMatKhau", request.auth.uid, uid);

  return { matKhau: pw, hoTen: target.data().hoTen };
});

// ===== Tạo đảng viên (tài khoản đăng nhập + hồ sơ trong một bước) =====
exports.taoDangVien = onCall(OPT, async (request) => {
  const db = await canQuanTri(request);
  const d = request.data || {};

  const hoTen = text(d.hoTen, 100, "họ tên", true);
  const chiBo = text(d.chiBo, 100, "chi bộ");
  const chucVu = text(d.chucVu, 100, "chức vụ");
  const cccd = typeof d.cccd === "string" ? d.cccd.trim() : "";
  if (!/^\d{12}$/.test(cccd)) throw new HttpsError("invalid-argument", "Số CCCD phải gồm 12 chữ số.");
  const role = d.role || "dangvien";
  if (!ROLES.includes(role)) throw new HttpsError("invalid-argument", "Quyền không hợp lệ.");

  let pw = typeof d.matKhau === "string" ? d.matKhau : "";
  if (pw) {
    if (pw.length < 8 || pw.length > 64) throw new HttpsError("invalid-argument", "Mật khẩu cần từ 8 đến 64 ký tự.");
    if (pw === cccd) throw new HttpsError("invalid-argument", "Không dùng số CCCD làm mật khẩu.");
  } else {
    pw = genPass(); // để trống thì tự sinh
  }

  const auth = getAuth();
  const email = toEmail(cccd);
  let user, daCoSan = false;
  try {
    user = await auth.createUser({ email, password: pw });
  } catch (e) {
    if (e.code !== "auth/email-already-exists") {
      throw new HttpsError("internal", "Không tạo được tài khoản đăng nhập.");
    }
    // Tài khoản đã có. Nếu đã có hồ sơ thì là trùng thật; nếu chưa có hồ sơ thì là tài khoản "mồ côi"
    // (do lần tạo cũ bị lỗi giữa chừng), dùng lại và đặt mật khẩu mới.
    const cu = await auth.getUserByEmail(email);
    const hs = await db.doc(`dangVien/${cu.uid}`).get();
    if (hs.exists) throw new HttpsError("already-exists", "CCCD này đã có tài khoản.");
    await auth.updateUser(cu.uid, { password: pw });
    user = cu; daCoSan = true;
  }

  try {
    await db.doc(`dangVien/${user.uid}`).set({
      hoTen, cccd, chiBo, chucVu, role, batBuocDoiMk: true, ngayTao: FieldValue.serverTimestamp(),
    });
  } catch (e) {
    if (!daCoSan) await auth.deleteUser(user.uid).catch(() => {}); // hoàn tác, không để lại tài khoản mồ côi
    throw new HttpsError("internal", "Không lưu được hồ sơ, đã hủy việc tạo tài khoản.");
  }

  await ghiNhatKy(db, "taoDangVien", request.auth.uid, user.uid, { hoTen, cccd, role });
  return { uid: user.uid, matKhau: pw, hoTen };
});

// ===== Sửa đảng viên (không đổi CCCD vì CCCD là tên đăng nhập) =====
exports.suaDangVien = onCall(OPT, async (request) => {
  const db = await canQuanTri(request);
  const uid = layUid(request.data);
  const d = request.data;

  const hoTen = text(d.hoTen, 100, "họ tên", true);
  const chiBo = text(d.chiBo, 100, "chi bộ");
  const chucVu = text(d.chucVu, 100, "chức vụ");
  const role = d.role;
  if (!ROLES.includes(role)) throw new HttpsError("invalid-argument", "Quyền không hợp lệ.");

  const ref = db.doc(`dangVien/${uid}`);
  const cu = await ref.get();
  if (!cu.exists) throw new HttpsError("not-found", "Không tìm thấy đảng viên.");
  const truoc = cu.data();

  if (truoc.role === "admin" && role !== "admin") {
    if (uid === request.auth.uid) throw new HttpsError("failed-precondition", "Không thể tự hạ quyền của chính mình.");
    if ((await demQuanTri(db)) <= 1) throw new HttpsError("failed-precondition", "Phải còn ít nhất một quản trị.");
  }

  await ref.update({ hoTen, chiBo, chucVu, role });

  // Đồng bộ các bài kiểm điểm: đổi tên ở mọi bài; đổi chi bộ chỉ với bài CHƯA nộp.
  // Bài đã nộp giữ chi bộ cũ vì đã thuộc chi bộ đó xét duyệt.
  const bai = await db.collection("kiemDiem").where("uid", "==", uid).get();
  let batch = db.batch(), n = 0;
  for (const b of bai.docs) {
    const cap = {};
    if (b.data().hoTen !== hoTen) cap.hoTen = hoTen;
    if (b.data().trangThai === "nhap" && b.data().chiBo !== chiBo) cap.chiBo = chiBo;
    if (!Object.keys(cap).length) continue;
    batch.update(b.ref, cap);
    if (++n % 400 === 0) { await batch.commit(); batch = db.batch(); }
  }
  if (n % 400 !== 0) await batch.commit();

  await ghiNhatKy(db, "suaDangVien", request.auth.uid, uid, {
    truoc: { hoTen: truoc.hoTen, chiBo: truoc.chiBo || "", chucVu: truoc.chucVu || "", role: truoc.role },
    sau: { hoTen, chiBo, chucVu, role },
  });
  return { ok: true };
});

// ===== Xóa đảng viên: xóa tài khoản đăng nhập và hồ sơ; GIỮ lại các bài kiểm điểm đã làm =====
exports.xoaDangVien = onCall(OPT, async (request) => {
  const db = await canQuanTri(request);
  const uid = layUid(request.data);
  if (uid === request.auth.uid) throw new HttpsError("failed-precondition", "Không thể tự xóa tài khoản của chính mình.");

  const ref = db.doc(`dangVien/${uid}`);
  const cu = await ref.get();
  if (!cu.exists) throw new HttpsError("not-found", "Không tìm thấy đảng viên.");
  const hs = cu.data();

  if (hs.role === "admin" && (await demQuanTri(db)) <= 1) {
    throw new HttpsError("failed-precondition", "Phải còn ít nhất một quản trị.");
  }

  try {
    await getAuth().deleteUser(uid);
  } catch (e) {
    if (e.code !== "auth/user-not-found") throw new HttpsError("internal", "Không xóa được tài khoản đăng nhập.");
  }
  await ref.delete();
  await ghiNhatKy(db, "xoaDangVien", request.auth.uid, uid, { hoTen: hs.hoTen, cccd: hs.cccd, chiBo: hs.chiBo || "", role: hs.role });
  return { ok: true, hoTen: hs.hoTen };
});

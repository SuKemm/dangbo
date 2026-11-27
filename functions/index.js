const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { randomInt } = require("crypto");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { onDocumentCreated, onDocumentUpdated } = require("firebase-functions/v2/firestore");
const { defineSecret } = require("firebase-functions/params");

initializeApp();

// App Check: chỉ cho phép gọi hàm từ đúng trang web của mình.
// Để false cho đến khi trang web đã gửi được mã App Check (xem hướng dẫn); sau đó đổi thành true rồi deploy lại.
const ENFORCE_APP_CHECK = false;
const OPT = { region: "asia-southeast1", maxInstances: 5, enforceAppCheck: ENFORCE_APP_CHECK };

// Tài khoản Gmail dùng để gửi thư. Cấu hình bằng: firebase functions:secrets:set MAIL_USER  và  MAIL_PASS
// (MAIL_PASS là "Mật khẩu ứng dụng" 16 ký tự của Gmail, không phải mật khẩu đăng nhập Gmail)
const MAIL_USER = defineSecret("MAIL_USER");
const MAIL_PASS = defineSecret("MAIL_PASS");
const WEB_URL = "https://dang-bo-kiem-diem.web.app";
const OPT_MAIL = { ...OPT, secrets: [MAIL_USER, MAIL_PASS] }; // hàm nào gửi thư thì dùng OPT_MAIL
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const mailUser = () => MAIL_USER.value().trim();
const mailPass = () => MAIL_PASS.value().replace(/\s+/g, ""); // mật khẩu ứng dụng không có khoảng trắng
const emailThat = (e) => typeof e === "string" && EMAIL_RE.test(e) && !e.endsWith("@tragiang.local");
const ROLES = ["admin", "bithu", "chiuy", "dangvien"];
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

// Quản trị hoặc bí thư chi bộ. Trả về db, hồ sơ người gọi và cờ laAdmin.
async function canQuanLy(request) {
  if (!request.auth) throw new HttpsError("unauthenticated", "Cần đăng nhập.");
  const db = getFirestore();
  const s = await db.doc(`dangVien/${request.auth.uid}`).get();
  const me = s.exists ? s.data() : null;
  if (!me || !["admin", "bithu"].includes(me.role)) {
    throw new HttpsError("permission-denied", "Chỉ quản trị hoặc bí thư chi bộ mới được thực hiện thao tác này.");
  }
  if (me.role === "bithu" && !me.chiBo) {
    throw new HttpsError("permission-denied", "Tài khoản bí thư chưa được gán chi bộ.");
  }
  return { db, me, laAdmin: me.role === "admin" };
}

// Bí thư chỉ được thao tác với đảng viên và chi ủy thuộc chi bộ của mình (quản trị thì không bị giới hạn)
function kiemTraPhamViBiThu(laAdmin, me, dich) {
  if (laAdmin) return;
  if ((dich.chiBo || "") !== (me.chiBo || "") || !["dangvien", "chiuy"].includes(dich.role)) {
    throw new HttpsError("permission-denied", "Bí thư chỉ được thao tác với đảng viên và chi ủy trong chi bộ của mình.");
  }
}

function text(v, max, ten, batBuoc = false) {
  const s = typeof v === "string" ? v.trim() : "";
  if (batBuoc && !s) throw new HttpsError("invalid-argument", `Thiếu ${ten}.`);
  if (s.length > max) throw new HttpsError("invalid-argument", `${ten} quá dài.`);
  return s;
}

// Email tùy chọn: để trống thì trả về "", sai dạng thì báo lỗi
function layEmail(v) {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  if (!s) return "";
  if (s.length > 100 || !emailThat(s)) throw new HttpsError("invalid-argument", "Email chưa đúng dạng ten@vidu.com.");
  return s;
}

// Gửi tài khoản + mật khẩu tạm qua email. Trả về true nếu gửi được, false nếu lỗi
// (khi lỗi, hàm gọi sẽ trả mật khẩu về màn hình quản trị để không bị kẹt).
async function guiMatKhau(den, hoTen, cccd, matKhau, datLai) {
  if (!emailThat(den)) return false;
  try {
    const nodemailer = require("nodemailer");
    const mail = nodemailer.createTransport({
      service: "gmail",
      auth: { user: mailUser(), pass: mailPass() },
    });
    await mail.sendMail({
      from: '"Kiểm điểm đảng viên" <' + mailUser() + ">",
      to: den,
      subject: datLai ? "Mật khẩu mới để đăng nhập hệ thống kiểm điểm" : "Tài khoản đăng nhập hệ thống kiểm điểm",
      text:
        "Chào " + (hoTen || "đồng chí") + ",\n\n" +
        (datLai ? "Mật khẩu của bạn đã được đặt lại.\n\n" : "Tài khoản của bạn đã được tạo.\n\n") +
        "Địa chỉ: " + WEB_URL + "\n" +
        "Tên đăng nhập (số CCCD): " + cccd + "\n" +
        "Mật khẩu tạm: " + matKhau + "\n\n" +
        "Bạn sẽ được yêu cầu đổi mật khẩu ngay khi đăng nhập lần đầu. Sau khi đổi, hãy xóa thư này.\n" +
        "Đây là thư tự động, vui lòng không trả lời.\n",
    });
    return true;
  } catch (e) {
    console.error("Gửi mật khẩu qua mail lỗi: " + (e.code || e.message)); // không ghi địa chỉ email vào log
    return false;
  }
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
exports.datLaiMatKhau = onCall(OPT_MAIL, async (request) => {
  const { db, me, laAdmin } = await canQuanLy(request);
  const uid = layUid(request.data);
  const target = await db.doc(`dangVien/${uid}`).get();
  if (!target.exists) throw new HttpsError("not-found", "Không tìm thấy đảng viên.");
  kiemTraPhamViBiThu(laAdmin, me, target.data());

  const pw = genPass();
  // Đặt cờ bắt buộc đổi mật khẩu TRƯỚC, để nếu bước sau lỗi thì không có mật khẩu tạm nào thoát khỏi diện phải đổi
  await db.doc(`dangVien/${uid}`).update({ batBuocDoiMk: true });
  await getAuth().updateUser(uid, { password: pw });
  await getAuth().revokeRefreshTokens(uid); // đăng xuất các phiên đang mở

  // Có email thật thì gửi thẳng cho người đó, quản trị không cần thấy mật khẩu
  const t = target.data();
  const daGuiMail = await guiMatKhau(t.email, t.hoTen, t.cccd, pw, true);
  await ghiNhatKy(db, "datLaiMatKhau", request.auth.uid, uid, { guiMail: daGuiMail });

  return daGuiMail
    ? { daGuiMail: true, email: t.email, hoTen: t.hoTen }
    : { daGuiMail: false, matKhau: pw, hoTen: t.hoTen, coEmail: emailThat(t.email) };
});

// ===== Tạo đảng viên (tài khoản đăng nhập + hồ sơ trong một bước) =====
exports.taoDangVien = onCall(OPT_MAIL, async (request) => {
  const { db, me, laAdmin } = await canQuanLy(request);
  const d = request.data || {};

  const hoTen = text(d.hoTen, 100, "họ tên", true);
  const chiBoGui = text(d.chiBo, 100, "chi bộ");
  if (!laAdmin && chiBoGui && chiBoGui !== me.chiBo) {
    throw new HttpsError("permission-denied", "Bí thư chỉ được thêm đảng viên vào chi bộ của mình.");
  }
  const chiBo = laAdmin ? chiBoGui : me.chiBo; // bí thư luôn tạo trong chi bộ của mình
  const chucVu = text(d.chucVu, 100, "chức vụ");
  const cccd = typeof d.cccd === "string" ? d.cccd.trim() : "";
  if (!/^\d{12}$/.test(cccd)) throw new HttpsError("invalid-argument", "Số CCCD phải gồm 12 chữ số.");
  const role = d.role || "dangvien";
  if (!ROLES.includes(role)) throw new HttpsError("invalid-argument", "Quyền không hợp lệ.");
  if (!laAdmin && !["dangvien", "chiuy"].includes(role)) {
    throw new HttpsError("permission-denied", "Bí thư chỉ được tạo tài khoản đảng viên hoặc chi ủy.");
  }
  const emailLienHe = layEmail(d.email);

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
      ...(emailLienHe ? { email: emailLienHe } : {}),
    });
  } catch (e) {
    if (!daCoSan) await auth.deleteUser(user.uid).catch(() => {}); // hoàn tác, không để lại tài khoản mồ côi
    throw new HttpsError("internal", "Không lưu được hồ sơ, đã hủy việc tạo tài khoản.");
  }

  const daGuiMail = emailLienHe ? await guiMatKhau(emailLienHe, hoTen, cccd, pw, false) : false;
  await ghiNhatKy(db, "taoDangVien", request.auth.uid, user.uid, { hoTen, cccd, role, guiMail: daGuiMail });
  return daGuiMail
    ? { uid: user.uid, daGuiMail: true, email: emailLienHe, hoTen }
    : { uid: user.uid, daGuiMail: false, matKhau: pw, hoTen, coEmail: !!emailLienHe };
});

// ===== Sửa đảng viên (không đổi CCCD vì CCCD là tên đăng nhập) =====
exports.suaDangVien = onCall(OPT, async (request) => {
  const { db, me, laAdmin } = await canQuanLy(request);
  const uid = layUid(request.data);
  const d = request.data;

  const hoTen = text(d.hoTen, 100, "họ tên", true);
  const chiBo = text(d.chiBo, 100, "chi bộ");
  const chucVu = text(d.chucVu, 100, "chức vụ");
  const role = d.role;
  if (!ROLES.includes(role)) throw new HttpsError("invalid-argument", "Quyền không hợp lệ.");
  const suaEmail = d.email !== undefined; // không gửi email lên thì giữ nguyên email cũ
  const email = suaEmail ? layEmail(d.email) : "";

  const ref = db.doc(`dangVien/${uid}`);
  const cu = await ref.get();
  if (!cu.exists) throw new HttpsError("not-found", "Không tìm thấy đảng viên.");
  const truoc = cu.data();

  if (!laAdmin) {
    kiemTraPhamViBiThu(laAdmin, me, truoc);
    if (!["dangvien", "chiuy"].includes(role)) throw new HttpsError("permission-denied", "Bí thư chỉ được đặt quyền đảng viên hoặc chi ủy.");
    if (chiBo !== (truoc.chiBo || "")) throw new HttpsError("permission-denied", "Bí thư không được đổi chi bộ của đảng viên.");
  }

  if (truoc.role === "admin" && role !== "admin") {
    if (uid === request.auth.uid) throw new HttpsError("failed-precondition", "Không thể tự hạ quyền của chính mình.");
    if ((await demQuanTri(db)) <= 1) throw new HttpsError("failed-precondition", "Phải còn ít nhất một quản trị.");
  }

  await ref.update({ hoTen, chiBo, chucVu, role, ...(suaEmail ? { email } : {}) });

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

// ===== Xóa thông báo (xóa luôn bản ghi "đã đọc" đi kèm) =====
exports.xoaThongBao = onCall(OPT, async (request) => {
  const db = await canQuanTri(request);
  const id = text(request.data && request.data.id, 128, "mã thông báo", true);
  if (id.includes("/")) throw new HttpsError("invalid-argument", "Mã thông báo không hợp lệ.");

  const ref = db.doc(`thongBao/${id}`);
  const tb = await ref.get();
  if (!tb.exists) throw new HttpsError("not-found", "Không tìm thấy thông báo (có thể đã bị xóa).");

  // Xóa các bản ghi "đã đọc" trước, rồi xóa thông báo
  const daDoc = await ref.collection("daDoc").listDocuments();
  for (let i = 0; i < daDoc.length; i += 400) {
    const batch = db.batch();
    daDoc.slice(i, i + 400).forEach((r) => batch.delete(r));
    await batch.commit();
  }
  await ref.delete();

  await ghiNhatKy(db, "xoaThongBao", request.auth.uid, id, { tieuDe: tb.data().tieuDe, doiTuong: tb.data().doiTuong });
  return { ok: true };
});

// ===== Nhắc nộp bài kiểm điểm =====
// Quản trị: nhắc được bất kỳ ai. Chi ủy: chỉ nhắc người trong chi bộ mình.
// Không gửi cho người đã nộp, và không nhắc lại một người quá 1 lần trong 6 giờ.
const CHO_NHAC_LAI = 6 * 60 * 60 * 1000;

exports.nhacNop = onCall(OPT, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "Cần đăng nhập.");
  const db = getFirestore();
  const meSnap = await db.doc(`dangVien/${request.auth.uid}`).get();
  const me = meSnap.exists ? meSnap.data() : null;
  if (!me || !["admin", "bithu", "chiuy"].includes(me.role)) {
    throw new HttpsError("permission-denied", "Chỉ quản trị, bí thư hoặc chi ủy mới được nhắc nộp bài.");
  }

  const d = request.data || {};
  const kyId = text(d.kyId, 128, "mã kỳ", true);
  if (kyId.includes("/")) throw new HttpsError("invalid-argument", "Mã kỳ không hợp lệ.");
  const kySnap = await db.doc(`kyKiemDiem/${kyId}`).get();
  if (!kySnap.exists) throw new HttpsError("not-found", "Không tìm thấy kỳ kiểm điểm.");
  const ky = kySnap.data();
  if (ky.trangThai !== "mo") throw new HttpsError("failed-precondition", "Kỳ này đã đóng, không cần nhắc nộp bài.");

  // Xác định người cần nhắc
  let ds;
  if (d.uid !== undefined) {
    const uid = layUid(d);
    const t = await db.doc(`dangVien/${uid}`).get();
    if (!t.exists) throw new HttpsError("not-found", "Không tìm thấy đảng viên.");
    if (me.role !== "admin" && (t.data().chiBo || "") !== (me.chiBo || "")) {
      throw new HttpsError("permission-denied", "Chỉ nhắc được người trong chi bộ của mình.");
    }
    ds = [{ uid, ...t.data() }];
  } else {
    const ref = me.role === "admin" ? db.collection("dangVien") : db.collection("dangVien").where("chiBo", "==", me.chiBo || "");
    ds = (await ref.get()).docs.map((x) => ({ uid: x.id, ...x.data() }));
  }
  ds = ds.filter((x) => x.uid !== request.auth.uid); // không tự nhắc mình

  let daNop = 0, boQua = 0;
  const can = [];
  if (ds.length) {
    const [kd, nhac] = await Promise.all([
      db.getAll(...ds.map((x) => db.doc(`kiemDiem/${kyId}_${x.uid}`))),
      db.getAll(...ds.map((x) => db.doc(`nhacNop/${kyId}_${x.uid}`))),
    ]);
    const bay = Date.now();
    ds.forEach((x, i) => {
      if (kd[i].exists && kd[i].data().trangThai === "daNop") { daNop++; return; }
      const t = nhac[i].exists ? nhac[i].data().thoiGian : null;
      if (t && bay - t.toMillis() < CHO_NHAC_LAI) { boQua++; return; }
      can.push(x);
    });
  }

  const han = ky.hanNop ? String(ky.hanNop).split("-").reverse().join("/") : "";
  const quaHan = ky.hanNop && new Date(ky.hanNop + "T23:59:59+07:00") < new Date();
  const noiDung = `Bạn chưa nộp bài kiểm điểm kỳ "${ky.ten}".`
    + (han ? (quaHan ? ` Đã quá hạn nộp (${han}).` : ` Hạn nộp: ${han}.`) : "")
    + " Vào mục Kiểm điểm để hoàn thành và nộp bài.";

  for (let i = 0; i < can.length; i += 200) {
    const batch = db.batch();
    can.slice(i, i + 200).forEach((x) => {
      batch.set(db.collection("thongBao").doc(), {
        tieuDe: `Nhắc nộp bài kiểm điểm: ${ky.ten}`,
        noiDung,
        doiTuong: "uid:" + x.uid,
        nguoiGui: me.hoTen,
        ngayGui: FieldValue.serverTimestamp(),
      });
      batch.set(db.doc(`nhacNop/${kyId}_${x.uid}`), { thoiGian: FieldValue.serverTimestamp() });
    });
    await batch.commit();
  }

  if (can.length) await ghiNhatKy(db, "nhacNop", request.auth.uid, null, { ky: ky.ten, soNguoi: can.length });
  return { daNhac: can.length, daNop, boQua };
});

// ===== Nhắc hạn nộp bài qua email: chạy tự động mỗi ngày lúc 8 giờ sáng =====
const MOC_NHAC = [3, 1, 0];  // nhắc khi còn 3 ngày, 1 ngày và đúng ngày hết hạn
const TOI_DA_MAIL = 400;     // Gmail giới hạn khoảng 500 thư mỗi ngày

exports.nhacHanTuDong = onSchedule(
  {
    schedule: "every day 08:00",
    timeZone: "Asia/Ho_Chi_Minh",
    region: "asia-southeast1",
    secrets: [MAIL_USER, MAIL_PASS],
    timeoutSeconds: 300,
  },
  async () => {
    const db = getFirestore();
    // Ngày hôm nay theo giờ Việt Nam, dạng yyyy-mm-dd (cùng dạng với hạn nộp lưu trong kỳ)
    const homNay = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });

    const kys = (await db.collection("kyKiemDiem").where("trangThai", "==", "mo").get()).docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((k) => k.hanNop)
      .map((k) => ({ ...k, con: Math.round((Date.parse(k.hanNop) - Date.parse(homNay)) / 864e5) }))
      .filter((k) => MOC_NHAC.includes(k.con));
    if (!kys.length) return;

    const nodemailer = require("nodemailer");
    const mail = nodemailer.createTransport({
      service: "gmail",
      auth: { user: mailUser(), pass: mailPass() },
    });

    // Chỉ gửi cho người đã khai email thật
    const dvs = (await db.collection("dangVien").get()).docs
      .map((d) => ({ uid: d.id, ...d.data() }))
      .filter((x) => emailThat(x.email));

    let tongGui = 0;
    for (const k of kys) {
      const daNop = new Set(
        (await db.collection("kiemDiem").where("kyId", "==", k.id).get()).docs
          .filter((d) => d.data().trangThai === "daNop")
          .map((d) => d.data().uid)
      );
      const han = k.hanNop.split("-").reverse().join("/");
      let gui = 0, loi = 0;
      for (const x of dvs) {
        if (daNop.has(x.uid)) continue;
        if (tongGui >= TOI_DA_MAIL) break;
        const thoiHan = k.con === 0 ? "hết hạn nộp vào hôm nay (" + han + ")" : "còn " + k.con + " ngày nữa là hết hạn nộp (" + han + ")";
        try {
          await mail.sendMail({
            from: '"Kiểm điểm đảng viên" <' + mailUser() + ">",
            to: x.email,
            subject: "Nhắc nộp bản kiểm điểm: " + k.ten,
            text:
              "Chào " + (x.hoTen || "đồng chí") + ",\n\n" +
              "Kỳ kiểm điểm \"" + k.ten + "\" " + thoiHan + ". Hệ thống ghi nhận bạn chưa nộp bài.\n\n" +
              "Vui lòng đăng nhập để nộp: " + WEB_URL + "\n\n" +
              "Đây là thư tự động, vui lòng không trả lời.\n",
          });
          gui++; tongGui++;
        } catch (e) {
          loi++;
          console.error("Gửi mail lỗi cho uid " + x.uid + ": " + (e.code || e.message)); // không ghi địa chỉ email vào log
        }
      }
      await ghiNhatKy(db, "nhacHanEmail", "he-thong", null, { ky: k.ten, daGui: gui, loi });
    }
  }
);

// ===== Gửi email khi quản trị đăng thông báo mới (chỉ khi tích "Gửi kèm email" lúc đăng) =====
// Gửi bằng BCC theo nhóm 50 người để người nhận không thấy địa chỉ của nhau; chỉ gửi cho người đã có email thật.
exports.guiMailThongBao = onDocumentCreated(
  {
    document: "thongBao/{id}",
    region: "asia-southeast1", // phải cùng vị trí với Firestore
    secrets: [MAIL_USER, MAIL_PASS],
    timeoutSeconds: 300,
  },
  async (event) => {
    const t = event.data && event.data.data();
    if (!t || t.guiMail !== true) return;
    const doiTuong = String(t.doiTuong || "");
    if (!doiTuong || doiTuong.startsWith("uid:")) return; // nhắc riêng từng người không gửi mail ở đây

    const db = getFirestore();
    try {
      // Firestore có thể gọi hàm lại cho cùng một sự kiện; dấu này đảm bảo mỗi thông báo chỉ gửi mail một lần
      await db.doc(`daGuiMailTb/${event.params.id}`).create({ ngay: FieldValue.serverTimestamp() });
    } catch (e) {
      return;
    }

    const tieuDe = String(t.tieuDe || "").replace(/[\r\n]+/g, " ").slice(0, 120);
    try {
      const q = doiTuong === "tatca" ? db.collection("dangVien") : db.collection("dangVien").where("chiBo", "==", doiTuong);
      const tatCa = [...new Set((await q.get()).docs.map((d) => String(d.data().email || "").trim().toLowerCase()).filter(emailThat))];
      const ds = tatCa.slice(0, TOI_DA_MAIL);
      if (!ds.length) {
        await ghiNhatKy(db, "guiMailThongBao", "he-thong", null, { tieuDe, doiTuong, daGui: 0, loi: 0, biCat: 0 });
        return;
      }

      const nodemailer = require("nodemailer");
      const mail = nodemailer.createTransport({ service: "gmail", auth: { user: mailUser(), pass: mailPass() } });
      const text =
        "Có thông báo mới từ " + (String(t.nguoiGui || "").slice(0, 80) || "quản trị") + ":\n\n" +
        tieuDe + "\n\n" + String(t.noiDung || "").slice(0, 3000) + "\n\n" +
        "Xem trên hệ thống: " + WEB_URL + "\n\n" +
        "Đây là thư tự động, vui lòng không trả lời.\n";

      let gui = 0, loi = 0;
      for (let i = 0; i < ds.length; i += 50) {
        const nhom = ds.slice(i, i + 50);
        try {
          await mail.sendMail({ from: '"Kiểm điểm đảng viên" <' + mailUser() + ">", to: mailUser(), bcc: nhom, subject: "Thông báo: " + tieuDe, text });
          gui += nhom.length;
        } catch (e) {
          loi += nhom.length;
          console.error("Gửi mail thông báo lỗi: " + (e.code || e.message)); // không ghi địa chỉ email vào log
        }
      }
      await ghiNhatKy(db, "guiMailThongBao", "he-thong", null, { tieuDe, doiTuong, daGui: gui, loi, biCat: tatCa.length - ds.length });
    } catch (e) {
      console.error("guiMailThongBao lỗi: " + (e.code || e.message));
    }
  }
);

// ===== Gửi email cho đảng viên khi bài kiểm điểm được xếp loại / nhận xét, hoặc bị trả lại để sửa =====
exports.guiMailKetQua = onDocumentUpdated(
  {
    document: "kiemDiem/{id}",
    region: "asia-southeast1", // phải cùng vị trí với Firestore
    secrets: [MAIL_USER, MAIL_PASS],
    timeoutSeconds: 120,
  },
  async (event) => {
    const truoc = event.data && event.data.before.data();
    const sau = event.data && event.data.after.data();
    if (!truoc || !sau || !sau.uid) return;

    let loai = null;
    if (sau.xepLoai && sau.xepLoai !== truoc.xepLoai) loai = "xepLoai";
    else if (truoc.trangThai === "daNop" && sau.trangThai === "nhap") loai = "traLai";
    if (!loai) return;

    const db = getFirestore();
    try {
      // Firestore có thể gọi hàm lại cho cùng một sự kiện; dấu này đảm bảo mỗi sự kiện chỉ gửi mail một lần
      await db.doc(`daGuiMailSuKien/${event.id}`).create({ ngay: FieldValue.serverTimestamp() });
    } catch (e) {
      return;
    }

    try {
      const [dv, ky] = await Promise.all([db.doc(`dangVien/${sau.uid}`).get(), db.doc(`kyKiemDiem/${sau.kyId}`).get()]);
      const email = dv.exists ? String(dv.data().email || "").trim().toLowerCase() : "";
      if (!emailThat(email)) return; // chưa có email thì thôi, người đó vẫn xem được trên web
      const tenKy = ky.exists ? String(ky.data().ten || "") : "";
      const han = ky.exists && ky.data().hanNop ? String(ky.data().hanNop).split("-").reverse().join("/") : "";
      const hoTen = dv.data().hoTen || "đồng chí";

      let tieuDe, noiDung;
      if (loai === "xepLoai") {
        tieuDe = "Bản kiểm điểm đã được xếp loại: " + tenKy;
        noiDung =
          "Bản kiểm điểm kỳ \"" + tenKy + "\" của bạn đã được xếp loại: " + sau.xepLoai + ".\n" +
          (sau.nhanXet ? "\nNhận xét: " + String(sau.nhanXet).slice(0, 2000) + "\n" : "") +
          (sau.nguoiNhanXet ? "\nNgười nhận xét: " + String(sau.nguoiNhanXet).slice(0, 80) + "\n" : "");
      } else {
        tieuDe = "Bản kiểm điểm được trả lại để sửa: " + tenKy;
        noiDung =
          "Bản kiểm điểm kỳ \"" + tenKy + "\" của bạn đã được trả lại để chỉnh sửa." +
          (han ? " Hạn nộp: " + han + "." : "") +
          "\nVui lòng đăng nhập, sửa và nộp lại.\n";
      }

      const nodemailer = require("nodemailer");
      const mail = nodemailer.createTransport({ service: "gmail", auth: { user: mailUser(), pass: mailPass() } });
      let daGui = 0, loi = 0;
      try {
        await mail.sendMail({
          from: '"Kiểm điểm đảng viên" <' + mailUser() + ">",
          to: email,
          subject: tieuDe.replace(/[\r\n]+/g, " ").slice(0, 150),
          text: "Chào " + hoTen + ",\n\n" + noiDung + "\nXem chi tiết: " + WEB_URL + "\n\nĐây là thư tự động, vui lòng không trả lời.\n",
        });
        daGui = 1;
      } catch (e) {
        loi = 1;
        console.error("Gửi mail kết quả lỗi: " + (e.code || e.message)); // không ghi địa chỉ email vào log
      }
      await ghiNhatKy(db, "guiMailKetQua", "he-thong", sau.uid, { ky: tenKy, loai, daGui, loi });
    } catch (e) {
      console.error("guiMailKetQua lỗi: " + (e.code || e.message));
    }
  }
);

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, updatePassword } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc, collection, getDocs, query, where, serverTimestamp, orderBy, limit } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-functions.js";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app-check.js";
import { capNhatQuyen } from "./menu.js?v=9";
import { inBaiKiemDiem } from "./print.js?v=7";
import { xuatWord } from "./word.js?v=1";
import { boDau } from "./util.js?v=8";
import { tongHop, veThongKe } from "./stats.js?v=8";

const firebaseConfig = {
  apiKey: "AIzaSyAfDe_iDi49VTNFVovxqGcTaroKmx_Lpyg",
  authDomain: "dang-bo-kiem-diem.firebaseapp.com",
  projectId: "dang-bo-kiem-diem",
  storageBucket: "dang-bo-kiem-diem.firebasestorage.app",
  messagingSenderId: "362615807274",
  appId: "1:362615807274:web:51c0b9883aade32416d253"
};

const app = initializeApp(firebaseConfig);

// App Check: dán khóa trang web (site key) reCAPTCHA Enterprise tạo ở Google Cloud (mục Fraud Defense) vào đây.
// Để trống thì chưa bật, trang web chạy như cũ.
const APPCHECK_SITE_KEY = "";
if (APPCHECK_SITE_KEY) {
  try { initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(APPCHECK_SITE_KEY), isTokenAutoRefreshEnabled: true }); }
  catch (e) { console.warn("Không bật được App Check", e); }
}
const auth = getAuth(app);
const db = getFirestore(app);
const fns = getFunctions(app, "asia-southeast1");

const $ = id => document.getElementById(id);
const toEmail = cccd => cccd + "@tragiang.local";

// Ghi một dòng vào nhật ký hoạt động (không để lỗi ghi nhật ký làm hỏng thao tác chính)
async function ghiNk(hanhDong, doiTuong, chiTiet){
  try {
    await setDoc(doc(collection(db, "nhatKy")), { hanhDong, nguoiThucHien: auth.currentUser.uid, doiTuong: doiTuong || null, chiTiet: chiTiet || null, thoiGian: serverTimestamp() });
  } catch(e){ /* bỏ qua */ }
}
const ROLE = { admin: "Quản trị", bithu: "Bí thư chi bộ", chiuy: "Chi ủy", dangvien: "Đảng viên" };
const laQuanLy = () => !!me && (me.role === "admin" || me.role === "bithu"); // quản trị, hoặc bí thư (chỉ trong chi bộ của mình)

// Ẩn/hiện mục menu và trang theo quyền (thuộc tính data-quyen trong index.html)
function apQuyenMenu(){
  document.querySelectorAll("[data-quyen]").forEach(e => e.classList.toggle("hidden", !e.dataset.quyen.split(",").includes(me.role)));
}
// Bí thư: chi bộ bị khóa theo chi bộ của mình và không chọn được quyền quản trị / bí thư
function gioiHanBiThu(){
  const bt = me.role === "bithu";
  ["aChiBo", "eChiBo"].forEach(i => { $(i).readOnly = bt; });
  if (bt) $("aChiBo").value = me.chiBo || "";
  ["aRole", "eRole"].forEach(i => [...$(i).options].forEach(o => { const cam = bt && (o.value === "admin" || o.value === "bithu"); o.disabled = cam; o.hidden = cam; }));
}
let me = null, forced = false;

function show(v){ ["vLogin","vPass","vApp"].forEach(x => $(x).classList.toggle("hidden", x !== v)); }
function say(el, text, ok){ el.textContent = text; el.className = "msg " + (ok ? "ok" : "err"); }
function errText(e){
  const c = e.code || "";
  if (c.includes("invalid-credential") || c.includes("wrong-password") || c.includes("user-not-found")) return "Sai số CCCD hoặc mật khẩu.";
  if (c.includes("too-many-requests")) return "Thử quá nhiều lần. Hãy đợi vài phút rồi thử lại.";
  if (c.includes("email-already-in-use")) return "CCCD này đã có tài khoản.";
  if (c.includes("weak-password")) return "Mật khẩu quá yếu, cần ít nhất 8 ký tự.";
  if (c.includes("permission-denied")) return "Bạn không có quyền thực hiện thao tác này.";
  if (c.includes("requires-recent-login")) return "Phiên đăng nhập đã cũ. Hãy đăng xuất, đăng nhập lại rồi đổi mật khẩu.";
  return "Có lỗi xảy ra (" + (c || e.message) + ").";
}

// Lỗi từ Cloud Functions: ưu tiên hiện thông báo tiếng Việt do server trả về
function fnErr(e){
  const m = e.message || "";
  if ((e.code || "").startsWith("functions/") && m && m.toLowerCase() !== "internal") return m;
  return errText(e);
}

// Đăng nhập
$("bLogin").onclick = async () => {
  const cccd = $("lCccd").value.trim(), pw = $("lPass").value;
  if (!/^\d{12}$/.test(cccd)) return say($("lMsg"), "Số CCCD phải gồm 12 chữ số.");
  if (!pw) return say($("lMsg"), "Hãy nhập mật khẩu.");
  $("bLogin").disabled = true; say($("lMsg"), "");
  try { await signInWithEmailAndPassword(auth, toEmail(cccd), pw); }
  catch(e){ say($("lMsg"), errText(e)); }
  $("bLogin").disabled = false;
};
$("lPass").onkeydown = e => { if (e.key === "Enter") $("bLogin").click(); };
$("bLogout").onclick = () => signOut(auth);

// Đổi mật khẩu
function openPass(isForced){
  forced = isForced;
  $("pTitle").textContent = isForced ? "Đặt mật khẩu mới" : "Đổi mật khẩu";
  $("pSub").textContent = isForced ? "Đây là lần đăng nhập đầu tiên. Bạn cần đổi mật khẩu trước khi tiếp tục." : "Nhập mật khẩu mới cho tài khoản của bạn.";
  $("bPassCancel").classList.toggle("hidden", isForced);
  $("pNew").value = $("pNew2").value = ""; say($("pMsg"), "");
  show("vPass");
}
$("bChange").onclick = () => openPass(false);
$("bPassCancel").onclick = () => show("vApp");
$("bPass").onclick = async () => {
  const a = $("pNew").value, b = $("pNew2").value;
  if (a.length < 8) return say($("pMsg"), "Mật khẩu cần ít nhất 8 ký tự.");
  if (a !== b) return say($("pMsg"), "Hai mật khẩu chưa giống nhau.");
  if (a === me.cccd) return say($("pMsg"), "Không dùng số CCCD làm mật khẩu.");
  $("bPass").disabled = true;
  try {
    await updatePassword(auth.currentUser, a);
    if (me.batBuocDoiMk) { await updateDoc(doc(db, "dangVien", auth.currentUser.uid), { batBuocDoiMk: false }); me.batBuocDoiMk = false; }
    await loadApp();
  } catch(e){ say($("pMsg"), errText(e)); }
  $("bPass").disabled = false;
};

// Trang chính
async function loadApp(){
  $("who").textContent = me.hoTen + " · " + ROLE[me.role];
  capNhatQuyen(me.role); // menu.js đã biết cả quyền "bithu" (xem bảng TRANG trong menu.js)
  apQuyenMenu(); gioiHanBiThu();
  const rows = [["Họ và tên", me.hoTen], ["Số CCCD", me.cccd], ["Chi bộ", me.chiBo || "—"], ["Chức vụ", me.chucVu || "—"], ["Quyền", ROLE[me.role]]];
  $("profile").innerHTML = rows.map(r => `<dt>${r[0]}</dt><dd></dd>`).join("");
  [...$("profile").querySelectorAll("dd")].forEach((d, i) => d.textContent = rows[i][1]);
  $("lhEmail").value = me.email || ""; $("lhSdt").value = me.sdt || ""; say($("lhMsg"), "");
  $("adminBox").classList.toggle("hidden", !laQuanLy());
  show("vApp");
  $("duyetBox").classList.toggle("hidden", me.role === "dangvien");
  $("thongKeBox").classList.toggle("hidden", me.role === "dangvien");
  $("kdForm").classList.add("hidden"); $("dDetail").classList.add("hidden");
  loadTb();
  loadKy();
  if (laQuanLy()) loadList();
  vaoTrang();
}

async function loadList(){
  // Bí thư chỉ đọc được đảng viên trong chi bộ của mình (quy tắc bảo mật yêu cầu truy vấn có điều kiện này)
  const snap = await getDocs(me.role === "admin" ? collection(db, "dangVien") : query(collection(db, "dangVien"), where("chiBo", "==", me.chiBo || "")));
  const list = snap.docs.map(d => ({ uid: d.id, ...d.data() })).sort((a, b) => (a.chiBo || "").localeCompare(b.chiBo || "") || a.hoTen.localeCompare(b.hoTen));
  $("count").textContent = list.length;
  existing = new Set(list.map(x => x.cccd));
  allMembers = list; fillChiBo();
  fillRChiBo(); renderList();
}

// Đổ danh sách chi bộ vào ô lọc (giữ lựa chọn hiện tại)
function fillRChiBo(){
  const s = $("rChiBo"), cur = s.value; s.textContent = "";
  const add = (v, t) => { const o = el("option", t); o.value = v; s.appendChild(o); };
  add("", "Tất cả chi bộ");
  [...new Set(allMembers.map(m => m.chiBo).filter(Boolean))].sort().forEach(c => add(c, c));
  if (allMembers.some(m => !m.chiBo)) add("__none", "(Chưa có chi bộ)");
  s.value = cur; if (s.value !== cur) s.value = "";
}

// Vẽ bảng theo ô tìm kiếm và các bộ lọc
function renderList(){
  const q = boDau($("rTim").value.trim()), cb = $("rChiBo").value, vai = $("rVai").value;
  const ds = allMembers.filter(x => (!q || boDau(x.hoTen).includes(q) || (x.cccd || "").includes(q))
    && (cb === "" || (cb === "__none" ? !x.chiBo : x.chiBo === cb)) && (!vai || x.role === vai));
  $("count").textContent = ds.length === allMembers.length ? allMembers.length : ds.length + "/" + allMembers.length;
  const tb = $("rows"); tb.innerHTML = "";
  if (!ds.length) { const tr = document.createElement("tr"), td = document.createElement("td"); td.colSpan = 8; td.textContent = "Không có ai phù hợp."; tr.appendChild(td); tb.appendChild(tr); }
  ds.forEach(x => {
    const tr = document.createElement("tr");
    [x.hoTen, x.cccd, x.chiBo || "—", x.chucVu || "—", ROLE[x.role] || x.role, x.email || "Chưa có", x.batBuocDoiMk ? "Chưa đổi mật khẩu" : "Đã kích hoạt"].forEach(t => {
      const td = document.createElement("td"); td.textContent = t; tr.appendChild(td);
    });
    const tdb = document.createElement("td"), b = document.createElement("button");
    b.className = "ghost small"; b.textContent = "Đặt lại mật khẩu"; b.onclick = () => resetPw(x, b);
    const bs = el("button", "Sửa", "ghost small"), bx = el("button", "Xóa", "ghost small danger");
    bs.style.marginLeft = bx.style.marginLeft = "6px";
    bs.onclick = () => openEdit(x); bx.onclick = () => xoaDv(x, bx);
    const duocSua = me.role === "admin" || x.role === "dangvien" || x.role === "chiuy"; // bí thư chỉ sửa đảng viên và chi ủy
    if (duocSua) tdb.append(b, bs);
    if (me.role === "admin") tdb.append(bx); // chỉ quản trị được xóa tài khoản
    tr.appendChild(tdb);
    tb.appendChild(tr);
  });
}
$("rTim").oninput = renderList; $("rChiBo").onchange = renderList; $("rVai").onchange = renderList;

async function resetPw(x, b){
  const dich = x.email ? "Mật khẩu mới sẽ được gửi qua email " + x.email + "." : "Người này chưa có email nên mật khẩu mới sẽ hiện trên màn hình để bạn gửi tay.";
  if (!confirm("Đặt lại mật khẩu cho " + x.hoTen + "? Mật khẩu cũ sẽ không dùng được nữa.\n" + dich)) return;
  b.disabled = true; say($("rMsg"), "Đang đặt lại...", true);
  try {
    const r = await httpsCallable(fns, "datLaiMatKhau")({ uid: x.uid });
    if (r.data.daGuiMail) say($("rMsg"), "Đã gửi mật khẩu mới cho " + r.data.hoTen + " qua email " + r.data.email + ". Họ sẽ phải đổi mật khẩu khi đăng nhập.", true);
    else say($("rMsg"), (r.data.coEmail ? "Gửi email không thành công. " : "Người này chưa có email. ") + "Mật khẩu tạm của " + r.data.hoTen + ": " + r.data.matKhau + "\nChỉ hiện một lần. Hãy gửi riêng cho người đó, họ sẽ phải đổi mật khẩu khi đăng nhập.", !r.data.coEmail);
    $("rMsg").style.whiteSpace = "pre-line";
    loadList();
  } catch(e){ say($("rMsg"), "Không đặt lại được: " + fnErr(e)); }
  b.disabled = false;
}

$("bAdd").onclick = async () => {
  const hoTen = $("aName").value.trim(), cccd = $("aCccd").value.trim(), pw = $("aPass").value;
  if (!hoTen) return say($("aMsg"), "Hãy nhập họ và tên.");
  if (!/^\d{12}$/.test(cccd)) return say($("aMsg"), "Số CCCD phải gồm 12 chữ số.");
  const email = $("aEmail").value.trim().toLowerCase();
  if (email && (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.endsWith("@tragiang.local"))) return say($("aMsg"), "Email chưa đúng dạng ten@vidu.com.");
  if (pw && pw.length < 8) return say($("aMsg"), "Mật khẩu ban đầu cần ít nhất 8 ký tự (hoặc để trống để hệ thống tự tạo).");
  $("bAdd").disabled = true; say($("aMsg"), "Đang tạo...", true);
  try {
    const r = await httpsCallable(fns, "taoDangVien")({
      hoTen, cccd, chiBo: $("aChiBo").value.trim(), chucVu: $("aChucVu").value.trim(), role: $("aRole").value, matKhau: pw, email
    });
    if (r.data.daGuiMail) say($("aMsg"), "Đã tạo tài khoản cho " + hoTen + " và gửi mật khẩu qua email " + r.data.email + ".\nHọ sẽ phải đổi mật khẩu khi đăng nhập lần đầu.", true);
    else say($("aMsg"), "Đã tạo tài khoản cho " + hoTen + ".\n" + (r.data.coEmail ? "Gửi email không thành công, hãy gửi tay.\n" : "") + "Số CCCD: " + cccd + "\nMật khẩu ban đầu: " + r.data.matKhau + "\nHãy gửi riêng cho họ, họ sẽ phải đổi mật khẩu khi đăng nhập lần đầu.", true);
    $("aMsg").style.whiteSpace = "pre-line";
    ["aName","aCccd","aChiBo","aChucVu","aEmail","aPass"].forEach(i => $(i).value = "");
    if (me.role === "bithu") $("aChiBo").value = me.chiBo || "";
    loadList();
  } catch(e){ say($("aMsg"), fnErr(e)); }
  $("bAdd").disabled = false;
};

// ===== Sửa / xóa đảng viên =====
let editUid = null;
function openEdit(x){
  editUid = x.uid;
  $("eName").value = x.hoTen || ""; $("eCccd").value = x.cccd || ""; $("eChiBo").value = x.chiBo || ""; $("eChucVu").value = x.chucVu || ""; $("eEmail").value = x.email || ""; $("eRole").value = x.role || "dangvien";
  say($("eMsg"), "");
  $("eBox").classList.remove("hidden"); $("eBox").scrollIntoView({ behavior: "smooth" });
}
$("bECancel").onclick = () => { editUid = null; $("eBox").classList.add("hidden"); };
$("bESave").onclick = async () => {
  const hoTen = $("eName").value.trim();
  if (!hoTen) return say($("eMsg"), "Hãy nhập họ và tên.");
  $("bESave").disabled = true; say($("eMsg"), "Đang lưu...", true);
  try {
    await httpsCallable(fns, "suaDangVien")({ uid: editUid, hoTen, chiBo: $("eChiBo").value.trim(), chucVu: $("eChucVu").value.trim(), role: $("eRole").value, email: $("eEmail").value.trim() });
    say($("eMsg"), "Đã lưu thay đổi.", true);
    await loadList();
  } catch(e){ say($("eMsg"), fnErr(e)); }
  $("bESave").disabled = false;
};
async function xoaDv(x, b){
  if (!confirm("XÓA " + x.hoTen + " (CCCD " + x.cccd + ")?\nTài khoản đăng nhập sẽ bị xóa vĩnh viễn. Các bài kiểm điểm đã làm vẫn được giữ lại.")) return;
  if (!confirm("Xác nhận lần cuối: xóa " + x.hoTen + "?")) return;
  b.disabled = true; say($("rMsg"), "Đang xóa...", true);
  try {
    const r = await httpsCallable(fns, "xoaDangVien")({ uid: x.uid });
    say($("rMsg"), "Đã xóa " + r.data.hoTen + ".", true);
    if (editUid === x.uid) $("bECancel").click();
    await loadList();
  } catch(e){ say($("rMsg"), fnErr(e)); b.disabled = false; }
};

// ===== Nhập từ Excel =====
let existing = new Set(), pending = [];
const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/đ/g, "d").replace(/[^a-z0-9]/g, "");
const sleep = ms => new Promise(r => setTimeout(r, ms));
function genPass(){
  const c = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789", a = new Uint32Array(8);
  crypto.getRandomValues(a); return [...a].map(n => c[n % c.length]).join("");
}
function roleOf(t){
  const s = norm(t);
  if (s.includes("quantri") || s === "admin") return "admin";
  if (s.includes("chiuy")) return "chiuy";   // cả nhãn cũ "Chi ủy / Bí thư chi bộ" vẫn hiểu là chi ủy
  if (s.includes("bithu")) return "bithu";
  return "dangvien";
}

$("bTpl").onclick = () => {
  const ws = XLSX.utils.aoa_to_sheet([["Họ tên", "CCCD", "Chi bộ", "Chức vụ", "Quyền", "Email"], ["Nguyễn Văn A", "000000000001", "Chi bộ 1", "Đảng viên", "Đảng viên", "nguyenvana@gmail.com"]]);
  ws["!cols"] = [{ wch: 24 }, { wch: 16 }, { wch: 16 }, { wch: 18 }, { wch: 14 }, { wch: 26 }];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "DanhSach");
  XLSX.writeFile(wb, "mau-danh-sach-dang-vien.xlsx");
};

$("xFile").onchange = async e => {
  pending = []; $("bImport").classList.add("hidden"); say($("xMsg"), "");
  const f = e.target.files[0]; if (!f) return;
  try {
    const wb = XLSX.read(await f.arrayBuffer(), { type: "array" });
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: "", raw: false });
    const seen = new Set(), errs = [];
    rows.forEach((r, i) => {
      const k = {}; Object.keys(r).forEach(h => k[norm(h)] = String(r[h]).trim());
      const hoTen = k.hoten || k.hovaten || "";
      let cccd = (k.cccd || "").replace(/\D/g, "");
      if (cccd.length === 11) cccd = "0" + cccd;
      const line = i + 2;
      if (!hoTen && !cccd) return;
      if (!hoTen) return errs.push("Dòng " + line + ": thiếu họ tên");
      if (!/^\d{12}$/.test(cccd)) return errs.push("Dòng " + line + " (" + hoTen + "): CCCD phải đủ 12 số");
      if (seen.has(cccd)) return errs.push("Dòng " + line + " (" + hoTen + "): CCCD trùng trong file");
      if (existing.has(cccd)) return errs.push("Dòng " + line + " (" + hoTen + "): CCCD đã có trong hệ thống, bỏ qua");
      const email = (k.email || "").toLowerCase();
      if (email && (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.endsWith("@tragiang.local"))) return errs.push("Dòng " + line + " (" + hoTen + "): email sai dạng");
      seen.add(cccd);
      pending.push({ hoTen, cccd, chiBo: k.chibo || "", chucVu: k.chucvu || "", role: roleOf(k.quyen), email });
    });
    const p = $("xPrev"); p.className = "msg";
    p.textContent = "Hợp lệ: " + pending.length + " người. Bỏ qua: " + errs.length + " dòng." + (errs.length ? "\n" + errs.slice(0, 15).join("\n") + (errs.length > 15 ? "\n... và " + (errs.length - 15) + " dòng nữa" : "") : "");
    p.style.whiteSpace = "pre-line";
    if (pending.length) { $("bImport").textContent = "Nhập " + pending.length + " đảng viên"; $("bImport").classList.remove("hidden"); }
  } catch(err){ say($("xPrev"), "Không đọc được file. Hãy dùng file .xlsx theo mẫu."); }
};

async function makeOne(p, pw){
  try {
    const r = await httpsCallable(fns, "taoDangVien")({ hoTen: p.hoTen, cccd: p.cccd, chiBo: p.chiBo, chucVu: p.chucVu, role: p.role, matKhau: pw, email: p.email });
    return r.data.daGuiMail ? "MAIL" : "OK";
  } catch(e){ return fnErr(e); }
}

$("bImport").onclick = async () => {
  if (!pending.length) return;
  if (!confirm("Tạo " + pending.length + " tài khoản? Không đóng trang cho đến khi xong.")) return;
  $("bImport").disabled = true; $("xFile").disabled = true;
  const warn = e => { e.preventDefault(); e.returnValue = ""; };
  window.addEventListener("beforeunload", warn);
  const out = [["Họ tên", "CCCD", "Chi bộ", "Chức vụ", "Quyền", "Email", "Mật khẩu ban đầu", "Kết quả"]];
  let ok = 0, mailed = 0;
  for (let i = 0; i < pending.length; i++) {
    const p = pending[i], pw = genPass();
    say($("xMsg"), "Đang nhập " + (i + 1) + "/" + pending.length + " ...", true);
    const r = await makeOne(p, pw);
    const taoDuoc = r === "OK" || r === "MAIL";
    if (taoDuoc) ok++;
    if (r === "MAIL") mailed++;
    // Đã gửi mail thì không ghi mật khẩu vào file; chỉ ghi mật khẩu cho người chưa có mail hoặc gửi mail lỗi
    out.push([p.hoTen, p.cccd, p.chiBo, p.chucVu, ROLE[p.role], p.email, r === "OK" ? pw : "", r === "MAIL" ? "Đã tạo, đã gửi mail" : r === "OK" ? (p.email ? "Đã tạo, gửi mail lỗi" : "Đã tạo, chưa có email") : r]);
    await sleep(100);
  }
  window.removeEventListener("beforeunload", warn);
  const ws = XLSX.utils.aoa_to_sheet(out); ws["!cols"] = [{ wch: 24 }, { wch: 16 }, { wch: 16 }, { wch: 18 }, { wch: 12 }, { wch: 26 }, { wch: 18 }, { wch: 40 }];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "KetQua");
  XLSX.writeFile(wb, "ket-qua-nhap-" + new Date().toISOString().slice(0, 10) + ".xlsx");
  say($("xMsg"), "Xong: tạo thành công " + ok + "/" + pending.length + ", đã gửi mail " + mailed + " người. File kết quả đã được tải về" + (ok > mailed ? "; những người chưa nhận được mail có mật khẩu trong file, hãy gửi riêng cho họ rồi xóa file này." : "."), ok === pending.length);
  pending = []; $("xFile").value = ""; $("xPrev").textContent = ""; $("bImport").classList.add("hidden");
  $("bImport").disabled = false; $("xFile").disabled = false;
  loadList();
};

// ===== Kỳ kiểm điểm =====
// Các mức xếp loại: sửa tại đây nếu đơn vị dùng mức khác
const XEP = ["Hoàn thành xuất sắc nhiệm vụ", "Hoàn thành tốt nhiệm vụ", "Hoàn thành nhiệm vụ", "Không hoàn thành nhiệm vụ"];
const el = (t, txt, cls) => { const e = document.createElement(t); if (txt != null) e.textContent = txt; if (cls) e.className = cls; return e; };
const fmtDate = s => s ? s.split("-").reverse().join("/") : "—";
const kdId = (kyId, uid) => kyId + "_" + uid;
let kyAll = [], duyet = [], formKy = null, formDoc = null, dCur = null;

(() => {
  const s = $("dXep"); const o0 = el("option", "Chọn mức xếp loại"); o0.value = ""; s.appendChild(o0);
  XEP.forEach(x => { const o = el("option", x); o.value = x; s.appendChild(o); });
})();

async function loadKy(){
  const s = await getDocs(collection(db, "kyKiemDiem"));
  kyAll = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (b.hanNop || "").localeCompare(a.hanNop || ""));
  await renderKy();
  if (me.role !== "dangvien") { fillDuyet(); fillThongKe(); }
}

async function renderKy(){
  const box = $("kyList"); box.textContent = "";
  if (!kyAll.length) { box.appendChild(el("p", "Chưa có kỳ kiểm điểm nào.", "sub")); return; }
  const mine = await Promise.all(kyAll.map(k => getDoc(doc(db, "kiemDiem", kdId(k.id, auth.currentUser.uid))).then(s => s.exists() ? s.data() : null).catch(() => null)));
  const nhac = [];
  kyAll.forEach((k, i) => {
    const m = mine[i], mo = k.trangThai === "mo";
    if (mo && (!m || m.trangThai === "nhap") && k.hanNop) {
      const days = Math.ceil((new Date(k.hanNop + "T23:59:59") - new Date()) / 864e5);
      nhac.push("Kỳ " + k.ten + ": bạn chưa nộp bài. " + (days < 0 ? "Đã quá hạn nộp (" + fmtDate(k.hanNop) + ")." : "Hạn nộp " + fmtDate(k.hanNop) + ", còn " + days + " ngày."));
    }
    const stt = !m ? "chưa làm" : m.xepLoai ? "đã xếp loại " + m.xepLoai : m.trangThai === "daNop" ? "đã nộp" : "đang soạn";
    const row = el("div", null, "ky"), info = el("div"), act = el("div");
    info.appendChild(el("b", k.ten));
    info.appendChild(el("p", "Hạn nộp " + fmtDate(k.hanNop) + ", " + (mo ? "đang mở" : "đã đóng") + ". Bài của tôi: " + stt + ".", "sub"));
    const b = el("button", mo && (!m || m.trangThai === "nhap") ? "Làm kiểm điểm" : "Xem bài của tôi", "small");
    b.onclick = () => openForm(k, m); act.appendChild(b);
    if (me.role === "admin") {
      const c = el("button", mo ? "Đóng kỳ" : "Mở lại", "ghost small"); c.style.marginLeft = "6px";
      c.onclick = async () => { await updateDoc(doc(db, "kyKiemDiem", k.id), { trangThai: mo ? "dong" : "mo" }); ghiNk(mo ? "dongKy" : "moKy", null, { ten: k.ten }); loadKy(); };
      act.appendChild(c);
    }
    row.append(info, act); box.appendChild(row);
  });
  const nb = $("nhac"); nb.textContent = "";
  nhac.forEach(t => { const d = el("div", t, "txt"); d.style.borderLeft = "4px solid var(--red)"; nb.appendChild(d); });
}

function openForm(k, m){
  formKy = k; formDoc = m;
  const edit = k.trangThai === "mo" && (!m || m.trangThai === "nhap");
  $("kdTitle").textContent = k.ten;
  $("fUu").value = m ? m.uuDiem || "" : ""; $("fHan").value = m ? m.hanChe || "" : ""; $("fPh").value = m ? m.phuongHuong || "" : "";
  ["fUu", "fHan", "fPh"].forEach(i => $(i).disabled = !edit);
  $("bLuu").classList.toggle("hidden", !edit); $("bNop").classList.toggle("hidden", !edit);
  const has = !!(m && m.xepLoai);
  $("kdRes").classList.toggle("hidden", !has);
  if (has) $("kdResTxt").textContent = "Xếp loại: " + m.xepLoai + (m.nhanXet ? "\nNhận xét: " + m.nhanXet : "");
  say($("kdMsg"), edit ? "" : (m && m.trangThai === "daNop" ? "Bài đã nộp, không sửa được. Cần sửa thì liên hệ quản trị." : "Kỳ này đã đóng."), true);
  $("kdForm").classList.remove("hidden"); $("kdForm").scrollIntoView({ behavior: "smooth" });
}

async function saveKd(submit){
  const v = { uuDiem: $("fUu").value.trim(), hanChe: $("fHan").value.trim(), phuongHuong: $("fPh").value.trim() };
  if (submit && (!v.uuDiem || !v.hanChe || !v.phuongHuong)) return say($("kdMsg"), "Cần điền đủ 3 mục trước khi nộp.");
  if (submit && !confirm("Nộp bài? Sau khi nộp bạn không sửa được nữa.")) return;
  const data = { ...v, trangThai: submit ? "daNop" : "nhap", capNhat: serverTimestamp() };
  if (submit) data.ngayNop = serverTimestamp();
  const ref = doc(db, "kiemDiem", kdId(formKy.id, auth.currentUser.uid));
  $("bLuu").disabled = $("bNop").disabled = true;
  try {
    if (formDoc) await updateDoc(ref, data);
    else await setDoc(ref, { kyId: formKy.id, uid: auth.currentUser.uid, hoTen: me.hoTen, chiBo: me.chiBo || "", ...data });
    const nd = (await getDoc(ref)).data();
    await loadKy(); openForm(formKy, nd);
    say($("kdMsg"), submit ? "Đã nộp bài." : "Đã lưu nháp.", true);
  } catch(e){ say($("kdMsg"), errText(e)); }
  $("bLuu").disabled = $("bNop").disabled = false;
}
const duLieuKd = () => ({
  chiBo: me.chiBo, hoTen: me.hoTen, chucVu: me.chucVu, kyTen: formKy && formKy.ten,
  uuDiem: $("fUu").value, hanChe: $("fHan").value, phuongHuong: $("fPh").value,
  nhanXet: formDoc && formDoc.nhanXet, xepLoai: formDoc && formDoc.xepLoai, nguoiNhanXet: formDoc && formDoc.nguoiNhanXet
});
$("bInKd").onclick = () => inBaiKiemDiem(duLieuKd());
$("bWordKd").onclick = async () => {
  const b = $("bWordKd"); b.disabled = true; say($("kdMsg"), "Đang tạo file Word...", true);
  try { await xuatWord(duLieuKd()); say($("kdMsg"), "Đã tạo file Word, xem trong thư mục Tải xuống.", true); }
  catch(e){ say($("kdMsg"), e.message || "Không tạo được file Word."); }
  b.disabled = false;
};
$("bLuu").onclick = () => saveKd(false);
$("bNop").onclick = () => saveKd(true);

$("bKy").onclick = async () => {
  const ten = $("kTen").value.trim(), han = $("kHan").value;
  if (!ten || !han) return say($("kMsg"), "Hãy nhập tên kỳ và hạn nộp.");
  try {
    await setDoc(doc(collection(db, "kyKiemDiem")), { ten, hanNop: han, trangThai: "mo", ngayTao: serverTimestamp() });
    ghiNk("taoKy", null, { ten, hanNop: han }); say($("kMsg"), "Đã tạo kỳ " + ten + ".", true); $("kTen").value = ""; $("kHan").value = ""; loadKy();
  } catch(e){ say($("kMsg"), errText(e)); }
};

// ----- Duyệt (chi ủy xem chi bộ mình, admin xem tất cả)
function fillDuyet(){
  const s = $("dKy"), cur = s.value; s.textContent = "";
  kyAll.forEach(k => { const o = el("option", k.ten); o.value = k.id; s.appendChild(o); });
  if (cur) s.value = cur;
  loadDuyet();
}
$("dKy").onchange = loadDuyet;
const sttOf = x => !x.kd || x.kd.trangThai !== "daNop" ? "Chưa nộp" : x.kd.xepLoai ? x.kd.xepLoai : "Chờ nhận xét";

// Danh sách người cần xét trong một kỳ, kèm bài kiểm điểm (nếu có). Quản trị: tất cả; chi ủy: chi bộ mình
async function layDsKy(kyId){
  const adm = me.role === "admin", cb = me.chiBo || "";
  const [ms, ks] = await Promise.all([
    getDocs(adm ? collection(db, "dangVien") : query(collection(db, "dangVien"), where("chiBo", "==", cb))),
    getDocs(adm ? query(collection(db, "kiemDiem"), where("kyId", "==", kyId)) : query(collection(db, "kiemDiem"), where("kyId", "==", kyId), where("chiBo", "==", cb)))
  ]);
  const kd = {}; ks.forEach(d => kd[d.data().uid] = { id: d.id, ...d.data() });
  return ms.docs.map(d => ({ uid: d.id, ...d.data(), kd: kd[d.id] || null }))
    .sort((a, b) => (a.chiBo || "").localeCompare(b.chiBo || "") || a.hoTen.localeCompare(b.hoTen));
}

async function loadDuyet(){
  const kyId = $("dKy").value; if (!kyId) { $("dRows").textContent = ""; $("dSum").textContent = ""; $("bNhacAll").classList.add("hidden"); return; }
  try { duyet = await layDsKy(kyId); renderDuyet(); }
  catch(e){ $("dSum").textContent = errText(e); }
}

const kyTenDuyet = () => (kyAll.find(k => k.id === $("dKy").value) || {}).ten || "";

function renderDuyet(){
  const ky = kyAll.find(k => k.id === $("dKy").value), mo = !!ky && ky.trangThai === "mo", meUid = auth.currentUser.uid;
  const nop = duyet.filter(x => x.kd && x.kd.trangThai === "daNop").length;
  const chua = duyet.filter(x => sttOf(x) === "Chưa nộp"), nhacDuoc = chua.filter(x => x.uid !== meUid);
  $("dSum").textContent = "Đã nộp " + nop + "/" + duyet.length + " người. Chưa nộp: " + chua.length + ".";
  $("bNhacAll").classList.toggle("hidden", !(mo && nhacDuoc.length));
  $("bNhacAll").textContent = "Nhắc " + nhacDuoc.length + " người chưa nộp";
  const loc = $("dLoc").value, q = boDau($("dTim").value.trim());
  const hien = duyet.filter(x => {
    const s = sttOf(x);
    if (q && !boDau(x.hoTen).includes(q)) return false;
    return loc === "all" || (loc === "chua" && s === "Chưa nộp") || (loc === "cho" && s === "Chờ nhận xét") || (loc === "xong" && !!(x.kd && x.kd.xepLoai));
  });
  const tb = $("dRows"); tb.textContent = "";
  if (!hien.length) { const tr = el("tr"), td = el("td", "Không có ai trong mục này."); td.colSpan = 4; tr.appendChild(td); tb.appendChild(tr); return; }
  hien.forEach(x => {
    const tr = el("tr");
    [x.hoTen, x.chiBo || "—", sttOf(x)].forEach(t => tr.appendChild(el("td", t)));
    const td = el("td");
    if (x.kd && x.kd.trangThai === "daNop") { const b = el("button", "Xem", "small"); b.onclick = () => openDetail(x); td.appendChild(b); }
    else if (mo && x.uid !== meUid) { const b = el("button", "Nhắc", "ghost small"); b.onclick = () => goiNhac({ kyId: ky.id, uid: x.uid }, b); td.appendChild(b); }
    tr.appendChild(td); tb.appendChild(tr);
  });
}
$("dLoc").onchange = renderDuyet; $("dTim").oninput = renderDuyet;

// Nhắc nộp bài: server kiểm tra quyền, bỏ qua người đã nộp và người vừa được nhắc trong 6 giờ
async function goiNhac(data, btn){
  const msg = $("dNhacMsg"); btn.disabled = true; say(msg, "Đang gửi nhắc...", true);
  try {
    const r = (await httpsCallable(fns, "nhacNop")(data)).data, ps = ["Đã nhắc " + r.daNhac + " người"];
    if (r.boQua) ps.push(r.boQua + " người vừa được nhắc trong 6 giờ qua nên bỏ qua");
    if (r.daNop) ps.push(r.daNop + " người đã nộp bài");
    say(msg, ps.join(", ") + ".", true);
  } catch(e){ say(msg, fnErr(e)); }
  btn.disabled = false;
}
$("bNhacAll").onclick = () => {
  const n = duyet.filter(x => sttOf(x) === "Chưa nộp" && x.uid !== auth.currentUser.uid).length;
  if (confirm("Gửi nhắc nộp bài tới " + n + " người chưa nộp?")) goiNhac({ kyId: $("dKy").value }, $("bNhacAll"));
};

function openDetail(x){
  dCur = x; const k = x.kd;
  $("dName").textContent = x.hoTen + " (" + (x.chiBo || "chưa có chi bộ") + ")";
  $("dTxt").textContent = "Ưu điểm, kết quả công tác:\n" + k.uuDiem + "\n\nHạn chế, khuyết điểm:\n" + k.hanChe + "\n\nPhương hướng khắc phục:\n" + k.phuongHuong;
  $("dNx").value = k.nhanXet || ""; $("dXep").value = k.xepLoai || "";
  $("bTra").classList.toggle("hidden", me.role !== "admin");
  say($("dMsg"), ""); $("dDetail").classList.remove("hidden"); $("dDetail").scrollIntoView({ behavior: "smooth" });
}
$("bDuyet").onclick = async () => {
  if (!$("dXep").value) return say($("dMsg"), "Hãy chọn mức xếp loại.");
  try {
    await updateDoc(doc(db, "kiemDiem", dCur.kd.id), { nhanXet: $("dNx").value.trim(), xepLoai: $("dXep").value, nguoiNhanXet: me.hoTen, ngayNhanXet: serverTimestamp() });
    ghiNk("nhanXet", dCur.uid, { ky: kyTenDuyet(), xepLoai: $("dXep").value }); say($("dMsg"), "Đã lưu nhận xét.", true); loadDuyet();
  } catch(e){ say($("dMsg"), errText(e)); }
};
$("bTra").onclick = async () => {
  if (!confirm("Trả bài lại để " + dCur.hoTen + " sửa? Nhận xét và xếp loại hiện có sẽ bị xóa.")) return;
  try {
    await updateDoc(doc(db, "kiemDiem", dCur.kd.id), { trangThai: "nhap", xepLoai: "", nhanXet: "" });
    ghiNk("traLaiBai", dCur.uid, { ky: kyTenDuyet() }); $("dDetail").classList.add("hidden"); loadDuyet();
  } catch(e){ say($("dMsg"), errText(e)); }
};
const duLieuDt = () => {
  const k = dCur.kd, xep = $("dXep").value;
  return {
    chiBo: dCur.chiBo, hoTen: dCur.hoTen, chucVu: dCur.chucVu, kyTen: kyTenDuyet(),
    uuDiem: k.uuDiem, hanChe: k.hanChe, phuongHuong: k.phuongHuong,
    nhanXet: $("dNx").value, xepLoai: xep, nguoiNhanXet: k.nguoiNhanXet || (xep ? me.hoTen : "")
  };
};
$("bInDt").onclick = () => { if (dCur) inBaiKiemDiem(duLieuDt()); };
$("bWordDt").onclick = async () => {
  if (!dCur) return;
  const b = $("bWordDt"); b.disabled = true; say($("dMsg"), "Đang tạo file Word...", true);
  try { await xuatWord(duLieuDt()); say($("dMsg"), "Đã tạo file Word, xem trong thư mục Tải xuống.", true); }
  catch(e){ say($("dMsg"), e.message || "Không tạo được file Word."); }
  b.disabled = false;
};
$("bXuat").onclick = () => {
  const k = kyAll.find(k => k.id === $("dKy").value);
  const rows = [["Họ tên", "CCCD", "Chi bộ", "Chức vụ", "Trạng thái", "Xếp loại", "Nhận xét"]];
  duyet.forEach(x => rows.push([x.hoTen, x.cccd, x.chiBo || "", x.chucVu || "", x.kd && x.kd.trangThai === "daNop" ? "Đã nộp" : "Chưa nộp", x.kd && x.kd.xepLoai || "", x.kd && x.kd.nhanXet || ""]));
  const ws = XLSX.utils.aoa_to_sheet(rows); ws["!cols"] = [{ wch: 24 }, { wch: 16 }, { wch: 16 }, { wch: 18 }, { wch: 14 }, { wch: 28 }, { wch: 40 }];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "KiemDiem");
  XLSX.writeFile(wb, "kiem-diem-" + (k ? k.ten : "ky").replace(/[\\/:*?"<>|]/g, "-") + ".xlsx");
};

// ===== Thông báo =====
let allMembers = [];
const ngayStr = t => t && t.toDate ? t.toDate().toLocaleDateString("vi-VN") : "vừa gửi";

function fillChiBo(){
  const s = $("tTo"), cur = s.value; s.textContent = "";
  const o0 = el("option", "Toàn đảng bộ"); o0.value = "tatca"; s.appendChild(o0);
  [...new Set(allMembers.map(m => m.chiBo).filter(Boolean))].sort().forEach(c => { const o = el("option", "Chỉ " + c); o.value = c; s.appendChild(o); });
  if (me && me.role === "bithu") { s.textContent = ""; const o = el("option", "Chi bộ " + (me.chiBo || "")); o.value = me.chiBo || ""; s.appendChild(o); } // bí thư chỉ gửi tới chi bộ của mình
  else if (cur) s.value = cur;
}

$("bTb").onclick = async () => {
  const tieuDe = $("tTitle").value.trim(), noiDung = $("tBody").value.trim(), doiTuong = $("tTo").value;
  if (!tieuDe || !noiDung) return say($("tMsg"), "Hãy nhập tiêu đề và nội dung.");
  $("bTb").disabled = true;
  try {
    const guiMail = $("tMail").checked;
    await setDoc(doc(collection(db, "thongBao")), { tieuDe, noiDung, doiTuong, nguoiGui: me.hoTen, ngayGui: serverTimestamp(), guiMail });
    ghiNk("guiThongBao", null, { tieuDe, doiTuong });
    say($("tMsg"), guiMail ? "Đã gửi thông báo. Email sẽ được gửi tới những người có email trong ít phút." : "Đã gửi thông báo.", true); $("tTitle").value = ""; $("tBody").value = ""; loadTb();
  } catch(e){ say($("tMsg"), errText(e)); }
  $("bTb").disabled = false;
};

async function loadTb(){
  const box = $("tbList"), cb = me.chiBo || "", C = collection(db, "thongBao"), uid = auth.currentUser.uid;
  try {
    const own = "uid:" + uid;
    // Quản trị: mọi thông báo chung (trừ nhắc riêng của người khác: mã bắt đầu bằng "uid:"); người khác: chung, chi bộ mình, và nhắc riêng cho mình
    const snaps = me.role === "admin"
      ? await Promise.all([getDocs(query(C, where("doiTuong", "<", "uid:"))), getDocs(query(C, where("doiTuong", ">=", "uid;"))), getDocs(query(C, where("doiTuong", "==", own)))])
      : await Promise.all([getDocs(query(C, where("doiTuong", "==", "tatca"))), getDocs(query(C, where("doiTuong", "==", cb))), getDocs(query(C, where("doiTuong", "==", own)))]);
    const seen = {}; snaps.forEach(s => s.forEach(d => seen[d.id] = { id: d.id, ...d.data() }));
    const ms = t => t.ngayGui && t.ngayGui.toMillis ? t.ngayGui.toMillis() : Date.now();
    const list = Object.values(seen).sort((a, b) => ms(b) - ms(a)).slice(0, 20);
    box.textContent = "";
    if (!list.length) { box.appendChild(el("p", "Chưa có thông báo nào.", "sub")); $("tbCount").textContent = ""; return; }
    const reads = await Promise.all(list.map(t => getDoc(doc(db, "thongBao", t.id, "daDoc", uid)).then(s => s.exists()).catch(() => false)));
    let unread = reads.filter(r => !r).length;
    const upd = () => $("tbCount").textContent = unread ? "(" + unread + " mới)" : "";
    upd();
    list.forEach((t, i) => {
      const d = el("details"), sm = el("summary"); sm.style.cssText = "cursor:pointer;padding:9px 0;border-bottom:1px solid var(--line)";
      sm.appendChild(el("b", t.tieuDe));
      const meta = el("span", ngayStr(t.ngayGui) + ", gửi tới " + (t.doiTuong === "tatca" ? "toàn đảng bộ" : t.doiTuong.startsWith("uid:") ? "riêng bạn" : t.doiTuong)); meta.style.cssText = "color:var(--mute);font-size:14px;margin-left:8px";
      sm.appendChild(meta);
      let nw = null;
      if (!reads[i]) { nw = el("span", "Mới"); nw.style.cssText = "color:var(--red);font-weight:700;margin-left:8px"; sm.appendChild(nw); }
      d.appendChild(sm); d.appendChild(el("div", t.noiDung, "txt"));
      if (me.role === "admin") {
        const b = el("button", "Xem ai đã đọc", "ghost small"), out = el("div", null, "msg"); out.style.whiteSpace = "pre-line";
        b.onclick = async () => {
          const rs = await getDocs(collection(db, "thongBao", t.id, "daDoc")), done = new Set(rs.docs.map(x => x.id));
          const tg = allMembers.filter(m => t.doiTuong === "tatca" || m.chiBo === t.doiTuong || "uid:" + m.uid === t.doiTuong);
          out.textContent = "Đã đọc " + rs.size + "/" + tg.length + " người." + (rs.size ? "\nĐã đọc: " + rs.docs.map(x => x.data().hoTen).join(", ") : "");
        };
        const bx = el("button", "Xóa thông báo", "ghost small danger"); bx.style.marginLeft = "6px";
        bx.onclick = async () => {
          if (!confirm("Xóa thông báo \"" + t.tieuDe + "\"? Không khôi phục được.")) return;
          bx.disabled = true;
          try { await httpsCallable(fns, "xoaThongBao")({ id: t.id }); loadTb(); }
          catch(e){ out.textContent = fnErr(e); out.className = "msg err"; bx.disabled = false; }
        };
        d.append(b, bx, out);
      }
      d.addEventListener("toggle", async () => {
        if (!d.open || !nw) return;
        try { await setDoc(doc(db, "thongBao", t.id, "daDoc", uid), { uid, hoTen: me.hoTen, chiBo: cb, ngay: serverTimestamp() }); nw.remove(); nw = null; unread--; upd(); } catch(e){}
      });
      box.appendChild(d);
    });
  } catch(e){ box.textContent = ""; box.appendChild(el("p", errText(e), "msg err")); }
}

// ===== Thống kê (quản trị: toàn đảng bộ; chi ủy: chi bộ mình) =====
let sTok = 0;
function fillThongKe(){
  const s = $("sKy"), cur = s.value; s.textContent = "";
  kyAll.forEach(k => { const o = el("option", k.ten); o.value = k.id; s.appendChild(o); });
  if (cur) s.value = cur;
  if (trangHienTai() === "thong-ke") taiThongKe();
}
$("sKy").onchange = () => taiThongKe();

async function taiThongKe(){
  if (!me || me.role === "dangvien") return;
  const kyId = $("sKy").value, body = $("sBody"), tok = ++sTok;
  if (!kyId) { body.textContent = ""; body.appendChild(el("p", "Chưa có kỳ kiểm điểm nào.", "sub")); return; }
  say($("sMsg"), "Đang tải...", true);
  try {
    const ds = await layDsKy(kyId);
    if (tok !== sTok) return; // đã chọn kỳ khác trong lúc chờ
    say($("sMsg"), "", true); veThongKe(tongHop(ds, XEP), body);
  } catch(e){ if (tok === sTok) say($("sMsg"), errText(e)); }
}

// ===== Nhật ký hoạt động (chỉ quản trị) =====
const NK = {
  datLaiMatKhau: "Đặt lại mật khẩu", taoDangVien: "Thêm đảng viên", suaDangVien: "Sửa thông tin đảng viên", xoaDangVien: "Xóa đảng viên",
  guiThongBao: "Gửi thông báo", xoaThongBao: "Xóa thông báo", nhacNop: "Nhắc nộp kiểm điểm",
  taoKy: "Tạo kỳ kiểm điểm", dongKy: "Đóng kỳ", moKy: "Mở lại kỳ", traLaiBai: "Trả bài để sửa", nhanXet: "Nhận xét, xếp loại",
  nhacHanEmail: "Gửi email nhắc hạn (tự động)", guiMailThongBao: "Gửi email thông báo (tự động)", guiMailKetQua: "Gửi email kết quả kiểm điểm (tự động)"
};
const NK_TRUONG = { hoTen: "Họ tên", chiBo: "Chi bộ", chucVu: "Chức vụ", role: "Quyền" };
let nkAll = [];

(() => {
  const s = $("nkLoc"), o0 = el("option", "Tất cả hành động"); o0.value = ""; s.appendChild(o0);
  Object.entries(NK).forEach(([k, v]) => { const o = el("option", v); o.value = k; s.appendChild(o); });
})();

function tenUid(uid, ct){
  if (!uid) return "—";
  if (uid === "he-thong") return "Hệ thống";
  const m = allMembers.find(x => x.uid === uid);
  if (m) return m.hoTen;
  return ct && ct.hoTen ? ct.hoTen + " (đã xóa)" : "(tài khoản đã xóa)";
}

function moTaNk(x){
  const c = x.chiTiet || {}, g = v => (v == null || v === "" ? "—" : v);
  switch (x.hanhDong) {
    case "taoDangVien": return c.hoTen + " (" + (ROLE[c.role] || c.role) + ")";
    case "suaDangVien": {
      const ds = Object.keys(NK_TRUONG).filter(k => ((c.truoc || {})[k] || "") !== ((c.sau || {})[k] || ""))
        .map(k => NK_TRUONG[k] + ": " + g(k === "role" ? ROLE[c.truoc[k]] : c.truoc[k]) + " → " + g(k === "role" ? ROLE[c.sau[k]] : c.sau[k]));
      return tenUid(x.doiTuong, c.sau) + (ds.length ? ". " + ds.join("; ") : ". Không có thay đổi.");
    }
    case "xoaDangVien": return c.hoTen + " (" + g(c.chiBo) + ")";
    case "guiThongBao": return "\"" + c.tieuDe + "\" gửi tới " + (c.doiTuong === "tatca" ? "toàn đảng bộ" : c.doiTuong);
    case "xoaThongBao": return "\"" + c.tieuDe + "\"";
    case "nhacNop": return "Kỳ " + c.ky + ": " + c.soNguoi + " người";
    case "taoKy": return c.ten + " (hạn nộp " + fmtDate(c.hanNop) + ")";
    case "dongKy": case "moKy": return c.ten;
    case "traLaiBai": return tenUid(x.doiTuong) + ", kỳ " + c.ky;
    case "nhanXet": return tenUid(x.doiTuong) + ", kỳ " + c.ky + ": " + g(c.xepLoai);
    case "datLaiMatKhau": return tenUid(x.doiTuong);
    case "guiMailThongBao": return "\"" + c.tieuDe + "\": gửi " + c.daGui + " thư, lỗi " + c.loi + (c.biCat ? ", bỏ qua " + c.biCat + " (quá giới hạn ngày)" : "");
    case "guiMailKetQua": return tenUid(x.doiTuong) + ", kỳ " + c.ky + ": " + (c.loai === "traLai" ? "báo trả bài" : "báo xếp loại") + (c.loi ? " (gửi lỗi)" : " (đã gửi)");
    case "nhacHanEmail": return "Kỳ " + c.ky + ": gửi " + c.daGui + " thư, lỗi " + c.loi;
    default: return "";
  }
}

function renderNk(){
  const loc = $("nkLoc").value, tb = $("nkRows"); tb.textContent = "";
  const ds = nkAll.filter(x => !loc || x.hanhDong === loc);
  if (!ds.length) { const tr = el("tr"), td = el("td", "Chưa có hoạt động nào."); td.colSpan = 4; tr.appendChild(td); tb.appendChild(tr); return; }
  ds.forEach(x => {
    const tr = el("tr");
    [x.thoiGian && x.thoiGian.toDate ? x.thoiGian.toDate().toLocaleString("vi-VN") : "vừa xong", NK[x.hanhDong] || x.hanhDong, tenUid(x.nguoiThucHien), moTaNk(x)]
      .forEach(t => tr.appendChild(el("td", t)));
    tb.appendChild(tr);
  });
}

async function loadNk(){
  say($("nkMsg"), "Đang tải...", true);
  try {
    if (!allMembers.length) await loadList();
    const s = await getDocs(query(collection(db, "nhatKy"), orderBy("thoiGian", "desc"), limit(200)));
    nkAll = s.docs.map(d => d.data());
    say($("nkMsg"), "", true); renderNk();
  } catch(e){ say($("nkMsg"), errText(e)); }
}
$("nkLoc").onchange = renderNk;
$("bNk").onclick = loadNk;

// Mở trang nào thì tải dữ liệu trang đó (nhật ký chỉ tải khi quản trị mở trang)
const trangHienTai = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch(e){ return ""; } };
function vaoTrang(){
  const t = trangHienTai();
  if (t === "nhat-ky" && me && me.role === "admin") loadNk();
  else if (t === "thong-ke" && me && me.role !== "dangvien") taiThongKe();
}
window.addEventListener("hashchange", vaoTrang);

// ===== Thông tin liên hệ (email, số điện thoại) =====
$("bLh").onclick = async () => {
  const email = $("lhEmail").value.trim().toLowerCase();
  const sdt = $("lhSdt").value.replace(/[\s.\-]/g, "");
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return say($("lhMsg"), "Email chưa đúng dạng ten@vidu.com.");
  if (email.endsWith("@tragiang.local")) return say($("lhMsg"), "Hãy nhập email thật của bạn.");
  if (sdt && !/^(0|\+84)\d{9}$/.test(sdt)) return say($("lhMsg"), "Số điện thoại cần đủ 10 số, ví dụ 0912345678.");
  $("bLh").disabled = true;
  try {
    await updateDoc(doc(db, "dangVien", auth.currentUser.uid), { email, sdt });
    me.email = email; me.sdt = sdt; $("lhEmail").value = email; $("lhSdt").value = sdt;
    say($("lhMsg"), email || sdt ? "Đã lưu thông tin liên hệ." : "Đã xóa thông tin liên hệ.", true);
  } catch(e){ say($("lhMsg"), errText(e)); }
  $("bLh").disabled = false;
};

// Theo dõi trạng thái đăng nhập
onAuthStateChanged(auth, async user => {
  if (!user) { me = null; $("lPass").value = ""; capNhatQuyen(null); show("vLogin"); return; }
  try {
    const s = await getDoc(doc(db, "dangVien", user.uid));
    if (!s.exists()) { await signOut(auth); show("vLogin"); say($("lMsg"), "Tài khoản chưa có hồ sơ đảng viên. Hãy liên hệ quản trị."); return; }
    me = s.data();
    if (me.batBuocDoiMk) openPass(true); else loadApp();
  } catch(e){ await signOut(auth); show("vLogin"); say($("lMsg"), errText(e)); }
});

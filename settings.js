import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged, signOut, sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const emailDisplay = document.getElementById("user-email-display");
let currentUserEmail = "";

onAuthStateChanged(auth, (user) => {
  if (!user) {
    window.location.href = "index.html";
  } else {
    currentUserEmail = user.email;
    emailDisplay.textContent = currentUserEmail;
  }
});

document.getElementById("send-reset-btn").addEventListener("click", async () => {
  if (!currentUserEmail) return;
  try {
    await sendPasswordResetEmail(auth, currentUserEmail);
    alert("پاسورڈ تبدیل کرنے کا لنک آپ کے ای میل پر بھیج دیا گیا ہے۔");
  } catch (err) {
    alert("مسئلہ: " + err.message);
  }
});

document.getElementById("settings-logout-btn").addEventListener("click", async () => {
  await signOut(auth);
  window.location.href = "index.html";
});

function downloadWordDocument(filename, title, headers, rows) {
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"}[ch]));
  const tableRows = rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("");
  const html = `<!DOCTYPE html><html lang="ur" dir="rtl"><head><meta charset="UTF-8"><style>
    body{font-family:Arial,'Noto Nastaliq Urdu',sans-serif;margin:28px;color:#111}
    h1{text-align:center;font-size:22px;margin:0 0 8px}
    p{text-align:center;margin:0 0 20px;color:#555}
    table{width:100%;border-collapse:collapse;table-layout:auto}
    th,td{border:1px solid #333;padding:9px 7px;text-align:center;font-size:13px}
    th{background:#e8eef5;font-weight:bold}
    thead{display:table-header-group} tr{page-break-inside:avoid}
  </style></head><body><h1>${escapeHtml(title)}</h1><p>Waqas Vegetable Accounts</p><table><thead><tr>${headers.map(h=>`<th>${escapeHtml(h)}</th>`).join("")}</tr></thead><tbody>${tableRows}</tbody></table></body></html>`;
  const blob = new Blob(["\ufeff", html], { type: "application/msword;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

document.getElementById("export-shops-btn").addEventListener("click", async () => {
  const snap = await getDocs(collection(db, "transactions"));
  const rows = [];
  snap.forEach((d) => {
    const t = d.data();
    rows.push([t.date || "", t.shopName || "", t.bill || 0, t.received || 0, t.baqayaWasool || 0]);
  });
  rows.sort((a,b) => String(a[0]).localeCompare(String(b[0])));
  downloadWordDocument("WaqasKhata_Shops_Backup.doc", "دکانوں کا مکمل کھاتا", ["تاریخ", "دکان کا نام", "بل", "وصول", "بقایا وصول"], rows);
});

document.getElementById("export-udhaar-btn").addEventListener("click", async () => {
  const snap = await getDocs(collection(db, "udhaar_transactions"));
  const rows = [];
  snap.forEach((d) => {
    const t = d.data();
    rows.push([t.date || "", t.personName || "", t.udhaar || 0, t.returned || 0, t.baqayaWasool || 0]);
  });
  rows.sort((a,b) => String(a[0]).localeCompare(String(b[0])));
  downloadWordDocument("WaqasKhata_Udhaar_Backup.doc", "ادھار لینے والوں کا مکمل کھاتا", ["تاریخ", "نام", "ادھار", "واپسی", "بقایا وصول"], rows);
});

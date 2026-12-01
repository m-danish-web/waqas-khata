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

function downloadCSV(filename, rows) {
  const csvContent = "\uFEFF" + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
}

document.getElementById("export-shops-btn").addEventListener("click", async () => {
  const snap = await getDocs(collection(db, "transactions"));
  const rows = [["تاریخ", "دکان کا نام", "بل", "وصول", "بقایا وصول"]];
  snap.forEach((d) => {
    const t = d.data();
    rows.push([t.date || "", t.shopName || "", t.bill || 0, t.received || 0, t.baqayaWasool || 0]);
  });
  downloadCSV("WaqasKhata_Shops_Backup.csv", rows);
});

document.getElementById("export-udhaar-btn").addEventListener("click", async () => {
  const snap = await getDocs(collection(db, "udhaar_transactions"));
  const rows = [["تاریخ", "نام", "ادھار", "واپسی", "بقایا وصول"]];
  snap.forEach((d) => {
    const t = d.data();
    rows.push([t.date || "", t.personName || "", t.udhaar || 0, t.returned || 0, t.baqayaWasool || 0]);
  });
  downloadCSV("WaqasKhata_Udhaar_Backup.csv", rows);
});

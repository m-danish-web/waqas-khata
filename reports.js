import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const periodSelect = document.getElementById("report-period");
const repBillEl = document.getElementById("rep-bill");
const repRecEl = document.getElementById("rep-received");
const repShopPendingEl = document.getElementById("rep-shop-pending");
const pendingShopsListEl = document.getElementById("pending-shops-list");

let allTxns = [];
let allUdhaarTxns = [];

onAuthStateChanged(auth, (user) => {
  if (!user) window.location.href = "index.html";
  else loadReportData();
});

function loadReportData() {
  onSnapshot(collection(db, "transactions"), (snap) => {
    allTxns = [];
    snap.forEach((d) => allTxns.push(d.data()));
    calculatePeriodReport();
  });

  // ادھار کی رپورٹ بھی منتخب دورانیے کے مطابق udhaar_transactions سے بنے گی۔
  onSnapshot(collection(db, "udhaar_transactions"), (snap) => {
    allUdhaarTxns = [];
    snap.forEach((d) => allUdhaarTxns.push(d.data()));
    calculatePeriodReport();
  });

  onSnapshot(collection(db, "shops"), (snap) => {
    let totalPending = 0;
    const pendingShops = [];
    snap.forEach((d) => {
      const s = d.data();
      const bal = Number(s.balance || 0);
      if (bal > 0) {
        totalPending += bal;
        pendingShops.push({ id: d.id, ...s, bal });
      }
    });
    repShopPendingEl.textContent = `Rs. ${totalPending.toLocaleString("en-PK")}`;

    pendingShops.sort((a, b) => b.bal - a.bal);
    if (pendingShops.length === 0) {
      pendingShopsListEl.innerHTML = `<p class="demo-note">کسی دکان پر کوئی بقایا نہیں ہے۔</p>`;
    } else {
      pendingShopsListEl.innerHTML = pendingShops.map((s) => `
        <div class="txn-card">
          <div class="txn-info">
            <h4>${s.name}</h4>
            <small>${s.areaName || "علاقہ"}</small>
          </div>
          <div class="txn-amount pending">
            <strong>Rs. ${s.bal.toLocaleString("en-PK")}</strong>
            <span>بقایا</span>
          </div>
        </div>
      `).join("");
    }
  });

}

function calculatePeriodReport() {
  const period = periodSelect.value;
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const currentMonthPrefix = todayStr.slice(0, 7);
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  let totalBill = 0;
  let totalRec = 0;

  allTxns.forEach((t) => {
    if (!t.date) return;
    let include = false;
    if (period === "all") include = true;
    else if (period === "today" && t.date === todayStr) include = true;
    else if (period === "month" && t.date.startsWith(currentMonthPrefix)) include = true;
    else if (period === "week" && new Date(t.date) >= weekAgo) include = true;

    if (include) {
      totalBill += Number(t.bill || 0);
      totalRec += Number(t.received || 0) + Number(t.baqayaWasool || 0);
    }
  });

  repBillEl.textContent = `Rs. ${totalBill.toLocaleString("en-PK")}`;
  repRecEl.textContent = `Rs. ${totalRec.toLocaleString("en-PK")}`;

  // منتخب مدت کے اندر درج ادھار منفی واپسی/وصولی = اس مدت کا خالص بقایا
  let totalUdhaarPending = 0;
  allUdhaarTxns.forEach((u) => {
    if (!u.date) return;
    let include = false;
    if (period === "all") include = true;
    else if (period === "today" && u.date === todayStr) include = true;
    else if (period === "month" && u.date.startsWith(currentMonthPrefix)) include = true;
    else if (period === "week" && new Date(u.date + "T00:00:00") >= weekAgo) include = true;

    if (include) {
      totalUdhaarPending += Number(u.udhaar || 0) -
        Number(u.returned || 0) -
        Number(u.baqayaWasool || 0);
    }
  });
  const udhaarPendingEl = document.getElementById("rep-udhaar-pending");
  if (udhaarPendingEl) {
    udhaarPendingEl.textContent = `Rs. ${Math.max(0, totalUdhaarPending).toLocaleString("en-PK")}`;
  }
}

periodSelect.addEventListener("change", calculatePeriodReport);

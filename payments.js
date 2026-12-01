import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, query, orderBy, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const filterDateInput = document.getElementById("filter-date");
const showAllBtn = document.getElementById("show-all-btn");
const totalAmountEl = document.getElementById("pay-total-amount");
const summaryLabelEl = document.getElementById("pay-summary-label");
const countEl = document.getElementById("pay-count");
const listEl = document.getElementById("payments-list");

let allPayments = [];

onAuthStateChanged(auth, (user) => {
  if (!user) window.location.href = "index.html";
  else loadPayments();
});

function loadPayments() {
  const q = query(collection(db, "transactions"), orderBy("timestamp", "desc"));
  onSnapshot(q, (snapshot) => {
    allPayments = [];
    snapshot.forEach((docSnap) => {
      const d = docSnap.data();
      const totalRec = Number(d.received || 0) + Number(d.baqayaWasool || 0);
      if (totalRec > 0) {
        allPayments.push({ ...d, totalRec });
      }
    });
    renderPayments(filterDateInput.value);
  });
}

function renderPayments(selectedDate) {
  const filtered = selectedDate
    ? allPayments.filter((p) => p.date === selectedDate)
    : allPayments;

  const total = filtered.reduce((sum, item) => sum + item.totalRec, 0);
  summaryLabelEl.textContent = selectedDate ? `${selectedDate} کی کل وصولی` : "کل وصول شدہ رقم";
  totalAmountEl.textContent = `Rs. ${total.toLocaleString("en-PK")}`;
  countEl.textContent = `${filtered.length} انٹریز`;

  if (filtered.length === 0) {
    listEl.innerHTML = `<p class="demo-note">اس تاریخ میں کوئی وصولی درج نہیں ہوئی۔</p>`;
    return;
  }

  listEl.innerHTML = filtered.map((item) => `
    <div class="txn-card">
      <div class="txn-info">
        <h4>${item.shopName || "دکان"}</h4>
        <small><i class="fa-regular fa-calendar"></i> ${item.date} • نقد: ${item.received || 0} | بقایا وصول: ${item.baqayaWasool || 0}</small>
      </div>
      <div class="txn-amount received">
        <strong>Rs. ${item.totalRec.toLocaleString("en-PK")}</strong>
        <span>وصول شدہ</span>
      </div>
    </div>
  `).join("");
}

filterDateInput.addEventListener("change", () => renderPayments(filterDateInput.value));
showAllBtn.addEventListener("click", () => {
  filterDateInput.value = "";
  renderPayments("");
});


import { auth, db, waitForWrite } from "./firebase-config.js";

import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import {
  collection,
  addDoc,
  doc,
  updateDoc,
  query,
  where,
  onSnapshot,
  getDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";


const params = new URLSearchParams(window.location.search);

const shopId = params.get("shopId");
const shopName = params.get("shopName") || "دکان";
const areaId = params.get("areaId") || "";
const areaName = params.get("areaName") || "";


document.getElementById("ledger-shop-name").textContent = shopName;

if (areaId) {
  document.getElementById("back-to-shops").href =
    `shops.html?areaId=${areaId}&areaName=${encodeURIComponent(areaName)}`;
}


function getTodayISO() {
  const n = new Date();

  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
}


function formatShortDate(iso) {
  if (!iso) return "";

  const p = iso.split("-");

  return `${p[2]}/${p[1]}`;
}


function getMonthTitle(iso) {
  if (!iso) return "";

  return new Date(iso + "T00:00:00").toLocaleDateString("ur-PK", {
    month: "long",
    year: "numeric"
  });
}


document.getElementById("entry-today-date").textContent = getTodayISO();


const billInput = document.getElementById("entry-bill");
const receivedInput = document.getElementById("entry-received");
const previewEl = document.getElementById("preview-balance");


function updatePreview() {

  const bill = Number(billInput.value || 0);
  const rec = Number(receivedInput.value || 0);

  if (bill > rec) {

    previewEl.innerHTML =
      `آج کا بقایا: <strong style="color:#dc2626">Rs. ${(bill - rec).toLocaleString("en-PK")}</strong>`;

  } else if (rec > bill) {

    previewEl.innerHTML =
      `ایڈوانس: <strong style="color:#2563eb">Rs. ${(rec - bill).toLocaleString("en-PK")}</strong>`;

  } else if (bill > 0) {

    previewEl.innerHTML =
      `<strong style="color:#15803d">✔ حساب کلیئر (کوئی بقایا نہیں)</strong>`;

  } else {

    previewEl.textContent = "بل اور وصول رقم لکھیں";

  }
}


billInput.addEventListener("input", updatePreview);
receivedInput.addEventListener("input", updatePreview);


onAuthStateChanged(auth, (user) => {

  if (!user) {

    window.location.href = "index.html";

  } else if (!shopId) {

    window.location.href = "areas.html";

  } else {

    loadLedger();

  }

});


// نئی انٹری محفوظ کرنا

document.getElementById("add-entry-form").addEventListener("submit", async (e) => {

  e.preventDefault();

  const bill = Number(billInput.value || 0);
  const received = Number(receivedInput.value || 0);

  if (bill === 0 && received === 0) {
    return alert("بل یا وصول رقم لکھیں۔");
  }

  const btn = document.getElementById("save-entry-btn");

  btn.disabled = true;

  try {

    await waitForWrite(addDoc(collection(db, "transactions"), {

      shopId,
      shopName,
      areaId,

      date: getTodayISO(),

      bill,
      received,

      baqayaWasool: 0,

      advanceExcludedFromSummary: false,

      timestamp: Date.now()

    }));

    billInput.value = "";
    receivedInput.value = "";

    updatePreview();

  } catch (err) {

    alert("مسئلہ: " + err.message);

  } finally {

    btn.disabled = false;

  }

});


// بقایا وصول کرنا

window.payBaqaya = async (docId, currentBaqaya, prevWasool) => {

  const amtStr = prompt(
    `بقایا رقم Rs. ${currentBaqaya} ہے۔ کتنا بقایا وصول ہوا؟`,
    currentBaqaya
  );

  if (amtStr === null) return;

  const amt = Number(amtStr);

  if (isNaN(amt) || amt <= 0 || amt > currentBaqaya) {

    return alert("درست رقم لکھیں۔");

  }

  try {

    const transactionRef = doc(db, "transactions", docId);
    // اگر بل درج کرتے وقت وصولی بالکل صفر تھی تو پہلی بقایا وصول اصل وصول والے خانے میں جائے۔
    // اگر پہلے وصولی درج تھی تو بقایا وصول کا موجودہ طریقہ برقرار رہے۔
    const transactionSnapshot = await getDoc(transactionRef);
    const transactionData = transactionSnapshot.exists() ? transactionSnapshot.data() : {};
    const firstCollection = Number(transactionData.received || 0) === 0 && Number(prevWasool || 0) === 0;
    await waitForWrite(updateDoc(transactionRef, firstCollection
      ? { received: amt }
      : { baqayaWasool: Number(prevWasool || 0) + amt }
    ));
    // پہلی وصولی received میں محفوظ ہو چکی ہے، اس لیے اسے دوبارہ collection میں درج نہیں کرتے
    // تاکہ ہوم پیج کی روزانہ وصولی دو مرتبہ شمار نہ ہو۔
    if (!firstCollection) {
      await waitForWrite(addDoc(collection(db, "shop_collections"), {
        shopId,
        shopName,
        amount: amt,
        date: getTodayISO(),
        timestamp: Date.now(),
        sourceTransactionId: docId
      }));
    }

  } catch (err) {

    alert("مسئلہ: " + err.message);

  }

};


// ایڈوانس پر مستقل ٹک لگانا

window.excludeAdvanceFromSummary = async (docId, checkbox) => {

  if (!checkbox.checked) {

    checkbox.checked = true;

    return;

  }

  checkbox.disabled = true;

  try {

    await waitForWrite(updateDoc(doc(db, "transactions", docId), {

      advanceExcludedFromSummary: true

    }));

  } catch (err) {

    checkbox.checked = false;
    checkbox.disabled = false;

    alert("ٹک محفوظ نہیں ہو سکا: " + err.message);

  }

};


// مکمل حساب شیئر کرنا

window.shareTotalSummary = (
  bill,
  received,
  remaining,
  baqayaWasool,
  advance
) => {

  const text = `🧾 *Waqas Vegetable Accounts*

دکان: *${shopName}*

📊 *مکمل کھاتے کا حساب*

• کل بل: Rs. ${bill.toLocaleString("en-PK")}
• کل وصولیات: Rs. ${received.toLocaleString("en-PK")}
• کل بقایاجات: Rs. ${remaining.toLocaleString("en-PK")}
• کل بقایاجات وصول: Rs. ${baqayaWasool.toLocaleString("en-PK")}
• کل ایڈوانس: Rs. ${advance.toLocaleString("en-PK")}

*Waqas Vegetable Accounts*`;

  if (navigator.share) {

    navigator.share({

      title: `${shopName} - مکمل حساب`,
      text

    }).catch(() => {});

  } else {

    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank"
    );

  }

};


// کھاتا لوڈ کرنا

// پہلے تازہ ترین 5 انٹریاں دکھائیں؛ ہر کلک پر 10 پرانی انٹریاں اوپر شامل ہوں گی۔
let olderEntriesToShow = 0;
let ledgerRowsCache = [];

const olderLedgerButton = document.getElementById("load-older-ledger");
olderLedgerButton.hidden = false;
olderLedgerButton.addEventListener("click", () => {
  const visibleCount = Math.min(ledgerRowsCache.length, 5 + olderEntriesToShow);
  const allEntriesVisible = visibleCount >= ledgerRowsCache.length;

  // مکمل حساب کھلا ہو تو دوبارہ صرف تازہ ترین 5 انٹریوں پر واپس آجائیں۔
  if (olderEntriesToShow > 0 && allEntriesVisible) {
    olderEntriesToShow = 0;
  } else {
    const remainingOlderEntries = ledgerRowsCache.length - visibleCount;
    if (remainingOlderEntries > 0) {
      olderEntriesToShow += Math.min(10, remainingOlderEntries);
    }
  }
  renderLedgerRows();
});

function isAdvanceExcluded(item) {
  return item.advanceExcludedFromSummary === true ||
    item.excludeAdvanceFromSummary === true ||
    item.excludeFromAdvanceSummary === true;
}

function renderLedgerRows() {
  const rows = ledgerRowsCache;
  const tbody = document.getElementById("ledger-tbody");
  const olderButton = document.getElementById("load-older-ledger");

  const visibleEntryCount = Math.min(rows.length, 5 + olderEntriesToShow);
  // rows پرانی سے نئی ترتیب میں ہیں؛ slice سے پرانی انٹریاں اوپر ظاہر ہوں گی۔
  const visibleRows = rows.slice(Math.max(0, rows.length - visibleEntryCount));

  // بٹن ہمیشہ نظر آئے گا؛ مکمل حساب کھلنے پر یہی بٹن مختصر کرنے کے لیے استعمال ہوگا۔
  olderButton.hidden = false;
  const allEntriesVisible = visibleEntryCount >= rows.length;
  const canCollapse = olderEntriesToShow > 0 && allEntriesVisible;
  olderButton.disabled = rows.length <= 5 && !canCollapse;
  olderButton.textContent = canCollapse ? "مختصر کریں" : "مزید دیکھیں";

  // تمام ریکارڈ کے ٹوٹل ہمیشہ مکمل رہیں گے، چاہے پرانا ڈیٹا چھپا ہو۔
  let grandBalance = 0, totalBill = 0, totalReceived = 0;
  let totalRemaining = 0, totalBaqayaWasool = 0, totalAdvance = 0;

  rows.forEach(item => {
    const bill = Number(item.bill || 0);
    const rec = Number(item.received || 0);
    const bWasool = Number(item.baqayaWasool || 0);
    const totalPaid = rec + bWasool;
    const remaining = Math.max(0, bill - totalPaid);
    const advance = Math.max(0, totalPaid - bill);
    grandBalance += bill - totalPaid;
    totalBill += bill;
    totalReceived += rec;
    totalRemaining += remaining;
    totalBaqayaWasool += bWasool;
    if (!isAdvanceExcluded(item)) totalAdvance += advance;
  });

  let html = "";
  let lastMonth = "";
  if (!rows.length) {
    html = `<tr><td colspan="6" style="padding:18px;color:#64748b;">ابھی کوئی انٹری درج نہیں ہوئی۔</td></tr>`;
  }

  visibleRows.forEach(item => {
    const bill = Number(item.bill || 0);
    const rec = Number(item.received || 0);
    const bWasool = Number(item.baqayaWasool || 0);
    const totalPaid = rec + bWasool;
    const remaining = Math.max(0, bill - totalPaid);
    const advance = Math.max(0, totalPaid - bill);
    const mTitle = getMonthTitle(item.date);

    if (mTitle !== lastMonth) {
      html += `<tr class="month-divider-row"><td colspan="6"><i class="fa-regular fa-calendar"></i> ${mTitle}</td></tr>`;
      lastMonth = mTitle;
    }

    const baqayaCell = remaining > 0
      ? `<span class="bal-red">${remaining.toLocaleString("en-PK")}</span>`
      : `<span class="bal-clear-green">✔</span>`;

    const baqayaWasoolCell = remaining > 0
      ? `${bWasool > 0 ? bWasool.toLocaleString("en-PK") + "<br>" : ""}
         <button class="btn-pay-baqaya" onclick="payBaqaya('${item.id}', ${remaining}, ${bWasool})">+ وصول</button>`
      : (bWasool > 0
        ? `<span class="rec-green">${bWasool.toLocaleString("en-PK")} ✔</span>`
        : "—");

    const advanceCell = advance > 0
      ? `<span class="adv-blue">${advance.toLocaleString("en-PK")}</span>
         <input type="checkbox" ${isAdvanceExcluded(item) ? "checked disabled" : ""}
          onchange="excludeAdvanceFromSummary('${item.id}', this)"
          title="اس ایڈوانس کو کل جمع سے خارج کریں"
          style="width:16px;height:16px;cursor:pointer;accent-color:#15803d;margin-right:5px;vertical-align:middle;" />`
      : "—";

    html += `<tr class="ledger-entry-row">
      <td>${formatShortDate(item.date)}</td>
      <td>${bill > 0 ? bill.toLocaleString("en-PK") : "—"}</td>
      <td class="rec-green">${rec > 0 ? rec.toLocaleString("en-PK") : "—"}</td>
      <td>${baqayaCell}</td>
      <td>${baqayaWasoolCell}</td>
      <td class="adv-blue">${advanceCell}</td>
    </tr>`;
  });

  html += `
    <tr class="ten-day-total-row">
      <td>ٹوٹل</td><td>بل</td><td>وصول</td><td>بقایا</td><td>بقایا وصول</td><td>ایڈوانس</td>
    </tr>
    <tr class="ten-day-values-row">
      <td>—</td>
      <td>${totalBill.toLocaleString("en-PK")}</td>
      <td><span class="rec-green">${totalReceived.toLocaleString("en-PK")}</span></td>
      <td><span class="bal-red">${totalRemaining.toLocaleString("en-PK")}</span></td>
      <td><span class="rec-green">${totalBaqayaWasool.toLocaleString("en-PK")}</span></td>
      <td><span class="adv-blue">${totalAdvance.toLocaleString("en-PK")}</span></td>
    </tr>
    <tr><td colspan="6" style="padding:10px;text-align:center;">
      <button class="btn-share-10" onclick="shareTotalSummary(${totalBill},${totalReceived},${totalRemaining},${totalBaqayaWasool},${totalAdvance})">
        <i class="fa-brands fa-whatsapp"></i> مکمل حساب شیئر کریں
      </button>
    </td></tr>`;

  tbody.innerHTML = html;

  document.getElementById("ledger-total-balance").textContent =
    grandBalance > 0 ? `کل بقایا: Rs. ${grandBalance.toLocaleString("en-PK")}` :
    grandBalance < 0 ? `کل ایڈوانس: Rs. ${Math.abs(grandBalance).toLocaleString("en-PK")}` :
    "حساب کلیئر (Rs. 0)";

  updateDoc(doc(db, "shops", shopId), { balance: grandBalance }).catch(() => {});
}

function loadLedger() {
  olderEntriesToShow = 0;
  onSnapshot(
    query(collection(db, "transactions"), where("shopId", "==", shopId)),
    snapshot => {
      ledgerRowsCache = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      ledgerRowsCache.sort((a, b) =>
        (a.timestamp || 0) - (b.timestamp || 0) || String(a.date || "").localeCompare(String(b.date || ""))
      );
      renderLedgerRows();
    }
  );
}
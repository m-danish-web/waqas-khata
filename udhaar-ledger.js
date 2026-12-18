import { auth, db, waitForWrite } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, addDoc, doc, updateDoc, query, where, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const params = new URLSearchParams(window.location.search);
const personId = params.get("personId");
const personName = params.get("personName") || "ادھار کھاتا";
document.getElementById("udhaar-person-name").textContent = personName;

// آج کی تاریخ خودکار حاصل کرنا
function getTodayISO() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
}
document.getElementById("udhaar-today-date").textContent = getTodayISO();

onAuthStateChanged(auth, (user) => {
  if (!user) window.location.href = "index.html";
  else if (!personId) window.location.href = "udhaar.html";
  else loadUdhaarLedger();
});

document.getElementById("add-udhaar-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const date = getTodayISO();
  const udhaar = Number(document.getElementById("u-amount").value || 0);
  const returned = 0;
  if (udhaar === 0) return alert("ادھار کی رقم درج کریں۔");

  const btn = document.getElementById("save-u-btn");
  btn.disabled = true;
  try {
    await waitForWrite(addDoc(collection(db, "udhaar_transactions"), {
      personId, personName, date, udhaar, returned, baqayaWasool: 0, timestamp: Date.now()
    }));
    document.getElementById("u-amount").value = "";
  } catch (err) {
    alert("مسئلہ: " + err.message);
  } finally {
    btn.disabled = false;
  }
});

window.payUdhaarBaqaya = async (docId, currentBaqaya, prevWasool) => {
  const dateInput = document.querySelector(`[data-return-date="${docId}"]`);
  const returnDate = dateInput?.value || "";
  if (!returnDate) return alert("پہلے واپسی کی تاریخ منتخب کریں۔");
  const amtStr = prompt(`بقایا ادھار Rs. ${currentBaqaya} ہے۔ کتنا وصول ہوا؟`, currentBaqaya);
  if (amtStr === null) return;
  const amt = Number(amtStr);
  if (isNaN(amt) || amt <= 0 || amt > Number(currentBaqaya)) return alert("درست رقم لکھیں۔ وصولی بقایا رقم سے زیادہ نہیں ہو سکتی۔");

  const newTotal = Number(prevWasool || 0) + amt;
  try {
    await waitForWrite(updateDoc(doc(db, "udhaar_transactions", docId), {
      baqayaWasool: newTotal,
      returnDate
    }));
  } catch (err) {
    alert("وصولی محفوظ نہیں ہوئی: " + err.message);
  }
};

function loadUdhaarLedger() {
  onSnapshot(query(collection(db, "udhaar_transactions"), where("personId", "==", personId)), async (snapshot) => {
    const rows = [];
    snapshot.forEach((d) => rows.push({ id: d.id, ...d.data() }));
    rows.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

    const tbody = document.getElementById("udhaar-tbody");
    if (rows.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="padding:18px; color:#64748b;">ابھی کوئی ادھار درج نہیں ہوا۔</td></tr>`;
      document.getElementById("udhaar-total-balance").textContent = "کل بقایا: Rs. 0";
      return;
    }

    let html = "";
    let grandBal = 0;

    rows.forEach((item) => {
      const u = Number(item.udhaar || 0);
      const ret = Number(item.returned || 0);
      const bW = Number(item.baqayaWasool || 0);
      const rem = u > (ret + bW) ? u - (ret + bW) : 0;
      grandBal += (u - (ret + bW));

      const baqayaCell = rem > 0
        ? `<span class="bal-red">${rem.toLocaleString("en-PK")}</span>`
        : `<span class="bal-clear-green">✔</span>`;

      const bWasoolCell = rem > 0
        ? `${bW > 0 ? bW + '<br>' : ''}<button class="btn-pay-baqaya" onclick="payUdhaarBaqaya('${item.id}', ${rem}, ${bW})">+ وصول</button>`
        : (bW > 0 ? `<span class="rec-green">${bW.toLocaleString("en-PK")} ✔</span>` : `—`);

      html += `
        <tr>
          <td>${item.date}</td>
          <td>${u > 0 ? u.toLocaleString("en-PK") : "—"}</td>
          <td><input type="date" class="udhaar-return-date" data-return-date="${item.id}" value="${item.returnDate || ""}" aria-label="واپسی کی تاریخ"></td>
          <td>${baqayaCell}</td>
          <td>${bWasoolCell}</td>
        </tr>`;
    });

    tbody.innerHTML = html;
    tbody.querySelectorAll(".udhaar-return-date").forEach(input => {
      input.addEventListener("change", async () => {
        try { await waitForWrite(updateDoc(doc(db, "udhaar_transactions", input.dataset.returnDate), { returnDate: input.value })); }
        catch (err) { alert("واپسی کی تاریخ محفوظ نہیں ہوئی: " + err.message); }
      });
    });
    document.getElementById("udhaar-total-balance").textContent = `کل بقایا: Rs. ${grandBal > 0 ? grandBal.toLocaleString("en-PK") : 0}`;
    try { await waitForWrite(updateDoc(doc(db, "udhaar_persons", personId), { balance: grandBal > 0 ? grandBal : 0 })); } catch (e) {}
  });
}
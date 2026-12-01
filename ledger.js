import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, addDoc, doc, updateDoc, query, where, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const params = new URLSearchParams(window.location.search);
const shopId = params.get("shopId");
const shopName = params.get("shopName") || "دکان";
const areaId = params.get("areaId") || "";
const areaName = params.get("areaName") || "";

document.getElementById("ledger-shop-name").textContent = shopName;
if (areaId) {
  document.getElementById("back-to-shops").href = `shops.html?areaId=${areaId}&areaName=${encodeURIComponent(areaName)}`;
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
  return new Date(iso + "T00:00:00").toLocaleDateString("ur-PK", { month: "long", year: "numeric" });
}

document.getElementById("entry-today-date").textContent = getTodayISO();

const billInput = document.getElementById("entry-bill");
const receivedInput = document.getElementById("entry-received");
const previewEl = document.getElementById("preview-balance");

function updatePreview() {
  const bill = Number(billInput.value || 0);
  const rec = Number(receivedInput.value || 0);
  if (bill > rec) {
    previewEl.innerHTML = `آج کا بقایا: <strong style="color:#dc2626">Rs. ${(bill - rec).toLocaleString("en-PK")}</strong>`;
  } else if (rec > bill) {
    previewEl.innerHTML = `اضافی / ایڈوانس: <strong style="color:#2563eb">Rs. ${(rec - bill).toLocaleString("en-PK")}</strong>`;
  } else if (bill > 0) {
    previewEl.innerHTML = `<strong style="color:#15803d">✔ حساب کلیئر (کوئی بقایا نہیں)</strong>`;
  } else {
    previewEl.textContent = "بل اور وصول رقم لکھیں";
  }
}
billInput.addEventListener("input", updatePreview);
receivedInput.addEventListener("input", updatePreview);

onAuthStateChanged(auth, (user) => {
  if (!user) window.location.href = "index.html";
  else if (!shopId) window.location.href = "areas.html";
  else loadLedger();
});

// نئی انٹری سیو کرنا
document.getElementById("add-entry-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const bill = Number(billInput.value || 0);
  const received = Number(receivedInput.value || 0);
  if (bill === 0 && received === 0) return alert("بل یا وصول رقم لکھیں۔");

  const btn = document.getElementById("save-entry-btn");
  btn.disabled = true;
  try {
    await addDoc(collection(db, "transactions"), {
      shopId,
      shopName,
      areaId,
      date: getTodayISO(),
      bill,
      received,
      baqayaWasool: 0,
      timestamp: Date.now()
    });
    billInput.value = "";
    receivedInput.value = "";
    updatePreview();
  } catch (err) {
    alert("مسئلہ: " + err.message);
  } finally {
    btn.disabled = false;
  }
});

// بقایا وصول درج کرنے کا بٹن
window.payBaqaya = async (docId, currentBaqaya, prevWasool) => {
  const amtStr = prompt(`بقایا رقم Rs. ${currentBaqaya} ہے۔ کتنا بقایا وصول ہوا؟`, currentBaqaya);
  if (amtStr === null) return;
  const amt = Number(amtStr);
  if (isNaN(amt) || amt <= 0) return alert("درست رقم لکھیں۔");

  await updateDoc(doc(db, "transactions", docId), {
    baqayaWasool: Number(prevWasool || 0) + amt
  });
};

// 10 دنوں کا حساب واٹس ایپ / شیئر کرنے کا فنکشن
window.shareTenDaySummary = (blockNum, bill, rec, prevBal, totalBal) => {
  const text = `🧾 *Waqas Vegetable Accounts*\nدکان: *${shopName}*\n📅 *10 دنوں کا حساب (حصہ #${blockNum})*\n\n• کل بل: Rs. ${bill.toLocaleString("en-PK")}\n• کل وصولی: Rs. ${rec.toLocaleString("en-PK")}\n• پچھلا بقایا: Rs. ${prevBal.toLocaleString("en-PK")}\n• *موجودہ کل بقایا: Rs. ${totalBal > 0 ? totalBal.toLocaleString("en-PK") : 0}*`;
  if (navigator.share) {
    navigator.share({ title: `${shopName} - 10 دنوں کا حساب`, text });
  } else {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  }
};

function loadLedger() {
  onSnapshot(query(collection(db, "transactions"), where("shopId", "==", shopId)), async (snapshot) => {
    const rawRows = [];
    snapshot.forEach((d) => rawRows.push({ id: d.id, ...d.data() }));
    rawRows.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

    const tbody = document.getElementById("ledger-tbody");
    if (rawRows.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="padding:18px; color:#64748b;">ابھی کوئی انٹری درج نہیں ہوئی۔</td></tr>`;
      document.getElementById("ledger-total-balance").textContent = "کل بقایا: Rs. 0";
      return;
    }

    // 1. ہر انٹری کا بنیادی حساب تیار کریں
    const processed = rawRows.map((item) => {
      const bill = Number(item.bill || 0);
      const rec = Number(item.received || 0);
      const bWasool = Number(item.baqayaWasool || 0);
      const totalPaid = rec + bWasool;

      return {
        ...item,
        bill,
        rec,
        bWasool,
        totalPaid,
        rem: bill > totalPaid ? bill - totalPaid : 0,       // باقی بقایا
        adv: totalPaid > bill ? totalPaid - bill : 0,       // باقی ایڈوانس
        autoCleared: 0                                      // خودکار ایڈجسٹ شدہ رقم
      };
    });

    // 2. روزانہ کا خودکار ایڈجسٹمنٹ سسٹم (پچھلا بقایا اور پچھلا ایڈوانس دونوں)
    for (let i = 0; i < processed.length; i++) {
      // اگر آج اضافی رقم ملی ہے تو پہلے پچھلے دنوں کا بقایا کاٹیں
      if (processed[i].adv > 0) {
        for (let j = 0; j < i; j++) {
          if (processed[j].rem > 0 && processed[i].adv > 0) {
            const cut = Math.min(processed[j].rem, processed[i].adv);
            processed[j].rem -= cut;
            processed[j].autoCleared += cut;
            processed[i].adv -= cut;
          }
        }
      }

      // اگر آج بقایا بن رہا ہے تو پچھلے دنوں کے ایڈوانس سے کاٹیں
      if (processed[i].rem > 0) {
        for (let j = 0; j < i; j++) {
          if (processed[j].adv > 0 && processed[i].rem > 0) {
            const cut = Math.min(processed[j].adv, processed[i].rem);
            processed[j].adv -= cut;
            processed[i].rem -= cut;
            processed[i].autoCleared += cut;
          }
        }
      }
    }

    // 3. ٹیبل میں دکھانا
    let html = "";
    let lastMonth = "";
    let grandBalance = 0;
    let tenBill = 0, tenRec = 0, prevBlockCarry = 0, blockCount = 0;

    processed.forEach((item, index) => {
      grandBalance += (item.bill - item.totalPaid);
      tenBill += item.bill;
      tenRec += item.totalPaid;

      const mTitle = getMonthTitle(item.date);
      if (mTitle !== lastMonth) {
        html += `<tr class="month-divider-row"><td colspan="6"><i class="fa-regular fa-calendar"></i> ${mTitle}</td></tr>`;
        lastMonth = mTitle;
      }

      const baqayaCell = item.rem > 0
        ? `<span class="bal-red">${item.rem.toLocaleString("en-PK")}</span>`
        : `<span class="bal-clear-green">✔</span>`;

      const totalWasoolDisplay = item.bWasool + item.autoCleared;
      const baqayaWasoolCell = item.rem > 0
        ? `${totalWasoolDisplay > 0 ? totalWasoolDisplay.toLocaleString("en-PK") + '<br>' : ''}<button class="btn-pay-baqaya" onclick="payBaqaya('${item.id}', ${item.rem}, ${item.bWasool})">+ وصول</button>`
        : (totalWasoolDisplay > 0 ? `<span class="rec-green">${totalWasoolDisplay.toLocaleString("en-PK")} ✔</span>` : `—`);

      html += `
        <tr>
          <td>${formatShortDate(item.date)}</td>
          <td>${item.bill > 0 ? item.bill.toLocaleString("en-PK") : "—"}</td>
          <td class="rec-green">${item.rec > 0 ? item.rec.toLocaleString("en-PK") : "—"}</td>
          <td>${baqayaCell}</td>
          <td>${baqayaWasoolCell}</td>
          <td class="adv-blue">${item.adv > 0 ? item.adv.toLocaleString("en-PK") : "—"}</td>
        </tr>`;

      // ہر 10 لائنوں کے بعد خودکار جمع + شیئر
      if ((index + 1) % 10 === 0) {
        blockCount++;
        const cumulativeTenBal = prevBlockCarry + (tenBill - tenRec);
        html += `
          <tr class="ten-day-total-row">
            <td>جمع (10 دن)</td>
            <td>${tenBill.toLocaleString("en-PK")}</td>
            <td>${tenRec.toLocaleString("en-PK")}</td>
            <td colspan="2">
              کل بقایا: ${cumulativeTenBal > 0 ? cumulativeTenBal.toLocaleString("en-PK") : 0}
              ${prevBlockCarry > 0 ? `<span class="prev-bal-note">(پچھلا شامل: ${prevBlockCarry.toLocaleString("en-PK")})</span>` : ""}
            </td>
            <td>
              <button class="btn-share-10" onclick="shareTenDaySummary(${blockCount}, ${tenBill}, ${tenRec}, ${prevBlockCarry}, ${cumulativeTenBal})">
                <i class="fa-brands fa-whatsapp"></i> شیئر
              </button>
            </td>
          </tr>`;
        prevBlockCarry = cumulativeTenBal;
        tenBill = 0;
        tenRec = 0;
      }
    });

    tbody.innerHTML = html;
    document.getElementById("ledger-total-balance").textContent =
      grandBalance > 0 ? `کل بقایا: Rs. ${grandBalance.toLocaleString("en-PK")}` :
      (grandBalance < 0 ? `کل ایڈوانس: Rs. ${Math.abs(grandBalance).toLocaleString("en-PK")}` : "حساب کلیئر (Rs. 0)");

    try {
      await updateDoc(doc(db, "shops", shopId), { balance: grandBalance });
    } catch (e) {}
  });
}

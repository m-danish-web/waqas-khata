
import { auth, db } from "./firebase-config.js";

import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import {
  collection,
  addDoc,
  doc,
  updateDoc,
  query,
  where,
  onSnapshot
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

    await addDoc(collection(db, "transactions"), {

      shopId,
      shopName,
      areaId,

      date: getTodayISO(),

      bill,
      received,

      baqayaWasool: 0,

      advanceExcludedFromSummary: false,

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

    await updateDoc(doc(db, "transactions", docId), {
      baqayaWasool: Number(prevWasool || 0) + amt
    });
    await addDoc(collection(db, "shop_collections"), {
      shopId,
      shopName,
      amount: amt,
      date: getTodayISO(),
      timestamp: Date.now(),
      sourceTransactionId: docId
    });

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

    await updateDoc(doc(db, "transactions", docId), {

      advanceExcludedFromSummary: true

    });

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

function loadLedger() {

  onSnapshot(

    query(
      collection(db, "transactions"),
      where("shopId", "==", shopId)
    ),

    async (snapshot) => {

      const rows = [];

      snapshot.forEach((d) => {

        rows.push({
          id: d.id,
          ...d.data()
        });

      });


      rows.sort((a, b) =>
        (a.timestamp || 0) - (b.timestamp || 0)
      );


      const tbody = document.getElementById("ledger-tbody");


      // تمام ٹوٹل

      let grandBalance = 0;

      let totalBill = 0;
      let totalReceived = 0;
      let totalRemaining = 0;
      let totalBaqayaWasool = 0;
      let totalAdvance = 0;


      let html = "";
      let lastMonth = "";


      if (rows.length === 0) {

        html += `
          <tr>
            <td colspan="6" style="padding:18px;color:#64748b;">
              ابھی کوئی انٹری درج نہیں ہوئی۔
            </td>
          </tr>
        `;

      }


      rows.forEach((item) => {

        const bill = Number(item.bill || 0);
        const rec = Number(item.received || 0);
        const bWasool = Number(item.baqayaWasool || 0);

        const totalPaid = rec + bWasool;

        const remaining = Math.max(0, bill - totalPaid);

        const advance = Math.max(0, totalPaid - bill);


        // مکمل بقایا بیلنس

        grandBalance += bill - totalPaid;


        // کل بل اور وصولیات

        totalBill += bill;

        totalReceived += rec;


        // صرف موجودہ باقی بقایا

        totalRemaining += remaining;


        // کل بقایا وصول

        totalBaqayaWasool += bWasool;


        // ٹک شدہ ایڈوانس کو ٹوٹل سے خارج کریں

        if (!item.advanceExcludedFromSummary) {

          totalAdvance += advance;

        }


        // مہینے کا عنوان

        const mTitle = getMonthTitle(item.date);

        if (mTitle !== lastMonth) {

          html += `
            <tr class="month-divider-row">
              <td colspan="6">
                <i class="fa-regular fa-calendar"></i>
                ${mTitle}
              </td>
            </tr>
          `;

          lastMonth = mTitle;

        }


        // بقایا

        const baqayaCell = remaining > 0

          ? `<span class="bal-red">${remaining.toLocaleString("en-PK")}</span>`

          : `<span class="bal-clear-green">✔</span>`;


        // بقایا وصول

        const baqayaWasoolCell = remaining > 0

          ? `
              ${bWasool > 0
                ? bWasool.toLocaleString("en-PK") + "<br>"
                : ""
              }

              <button
                class="btn-pay-baqaya"
                onclick="payBaqaya('${item.id}', ${remaining}, ${bWasool})">
                + وصول
              </button>
            `

          : (

              bWasool > 0

                ? `<span class="rec-green">${bWasool.toLocaleString("en-PK")} ✔</span>`

                : "—"

            );


        // ایڈوانس اور ٹک

        const advanceCell = advance > 0

          ? `
              <span class="adv-blue">
                ${advance.toLocaleString("en-PK")}
              </span>

              <input
                type="checkbox"
                ${item.advanceExcludedFromSummary ? "checked disabled" : ""}
                onchange="excludeAdvanceFromSummary('${item.id}', this)"
                title="اس ایڈوانس کو کل جمع سے خارج کریں"
                style="
                  width:16px;
                  height:16px;
                  cursor:pointer;
                  accent-color:#15803d;
                  margin-right:5px;
                  vertical-align:middle;
                "
              />
            `

          : "—";


        // روزانہ کی قطار

        html += `
          <tr ${item.id === rows[rows.length - 1]?.id ? 'id="latest-ledger-entry"' : ''} class="ledger-entry-row">

            <td>${formatShortDate(item.date)}</td>

            <td>
              ${bill > 0 ? bill.toLocaleString("en-PK") : "—"}
            </td>

            <td class="rec-green">
              ${rec > 0 ? rec.toLocaleString("en-PK") : "—"}
            </td>

            <td>
              ${baqayaCell}
            </td>

            <td>
              ${baqayaWasoolCell}
            </td>

            <td class="adv-blue">
              ${advanceCell}
            </td>

          </tr>
        `;

      });


      // ٹوٹل کے عنوانات کی پہلی مکمل لائن

      html += `
        <tr class="ten-day-total-row">

          <td>ٹوٹل</td>
          <td>بل</td>
          <td>وصول</td>
          <td>بقایا</td>
          <td>بقایا وصول</td>
          <td>ایڈوانس</td>

        </tr>


        <!-- ٹوٹل کی رقم کی دوسری مکمل لائن -->

        <tr class="ten-day-values-row">

          <td>—</td>

          <td>${totalBill.toLocaleString("en-PK")}</td>

          <td><span class="rec-green">${totalReceived.toLocaleString("en-PK")}</span></td>

          <td><span class="bal-red">${totalRemaining.toLocaleString("en-PK")}</span></td>

          <td><span class="rec-green">${totalBaqayaWasool.toLocaleString("en-PK")}</span></td>

          <td><span class="adv-blue">${totalAdvance.toLocaleString("en-PK")}</span></td>

        </tr>


        <!-- مکمل حساب شیئر کرنے کا بٹن -->

        <tr>

          <td colspan="6" style="padding:10px;text-align:center;">

            <button
              class="btn-share-10"
              onclick="shareTotalSummary(
                ${totalBill},
                ${totalReceived},
                ${totalRemaining},
                ${totalBaqayaWasool},
                ${totalAdvance}
              )"
            >

              <i class="fa-brands fa-whatsapp"></i>
              مکمل حساب شیئر کریں

            </button>

          </td>

        </tr>
      `;


      tbody.innerHTML = html;

      // دکان کھلتے ہی تازہ ترین انٹری دکھائیں؛ پرانی انٹریاں اوپر اسکرول کرنے پر ملیں گی۔
      const latestEntry = document.getElementById("latest-ledger-entry");
      if (latestEntry) latestEntry.scrollIntoView({ block: "end", behavior: "auto" });

      // اوپر کل بقایا

      document.getElementById("ledger-total-balance").textContent =

        grandBalance > 0

          ? `کل بقایا: Rs. ${grandBalance.toLocaleString("en-PK")}`

          : grandBalance < 0

            ? `کل ایڈوانس: Rs. ${Math.abs(grandBalance).toLocaleString("en-PK")}`

            : "حساب کلیئر (Rs. 0)";


      // دکان کا بیلنس اپڈیٹ

      try {

        await updateDoc(
          doc(db, "shops", shopId),
          { balance: grandBalance }
        );

      } catch (e) {}

    }

  );

}

import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, addDoc, deleteDoc, doc, query, where, getDocs, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const params = new URLSearchParams(window.location.search);
const areaId = params.get("areaId");
const areaName = params.get("areaName") || "تمام دکانیں";
document.getElementById("page-area-title").textContent = areaName;

const addShopForm = document.getElementById("add-shop-form");
const shopNameInput = document.getElementById("shop-name");
const saveShopBtn = document.getElementById("save-shop-btn");
const shopsListEl = document.getElementById("shops-list");
const shopsCountEl = document.getElementById("shops-count");

onAuthStateChanged(auth, (user) => {
  if (!user) window.location.href = "index.html";
  else loadShops();
});

addShopForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = shopNameInput.value.trim();
  if (!name) return;
  saveShopBtn.disabled = true;
  try {
    await addDoc(collection(db, "shops"), {
      name, areaId: areaId || "general", areaName, balance: 0, createdAt: serverTimestamp()
    });
    shopNameInput.value = "";
  } catch (err) {
    alert("مسئلہ: " + err.message);
  } finally {
    saveShopBtn.disabled = false;
  }
});

function loadShops() {
  const q = areaId ? query(collection(db, "shops"), where("areaId", "==", areaId)) : query(collection(db, "shops"));
  onSnapshot(q, (snapshot) => {
    shopsCountEl.textContent = `${snapshot.size} دکانیں`;
    if (snapshot.empty) {
      shopsListEl.innerHTML = `<p class="demo-note">ابھی کوئی دکان شامل نہیں ہوئی۔</p>`;
      return;
    }
    shopsListEl.innerHTML = "";
    snapshot.forEach((docSnap) => {
      const shop = docSnap.data();
      const bal = Number(shop.balance || 0);
      const card = document.createElement("div");
      card.className = "area-card";
      card.innerHTML = `
        <a href="ledger.html?shopId=${docSnap.id}&shopName=${encodeURIComponent(shop.name)}&areaId=${areaId || ""}&areaName=${encodeURIComponent(areaName)}" class="area-link">
          <div class="area-icon"><i class="fa-solid fa-store"></i></div>
          <div class="area-details">
            <h4>${shop.name}</h4>
            <small style="color:${bal > 0 ? '#dc2626' : '#15803d'}; font-weight:700;">
              ${bal > 0 ? 'کل بقایا: Rs. ' + bal.toLocaleString("en-PK") : (bal < 0 ? 'ایڈوانس: Rs. ' + Math.abs(bal).toLocaleString("en-PK") : 'حساب کلیئر (Rs. 0)')}
            </small>
          </div>
        </a>
        <button class="btn-delete-icon" data-id="${docSnap.id}" data-name="${shop.name}">
          <i class="fa-solid fa-trash"></i>
        </button>`;
      shopsListEl.appendChild(card);
    });

    document.querySelectorAll(".btn-delete-icon").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-id");
        const name = btn.getAttribute("data-name");
        if (!confirm(`کیا آپ واقعی "${name}" کو حذف کرنا چاہتے ہیں؟`)) return;
        if (!confirm(`کیا آپ "${name}" کا پورا حساب کتاب بھی ہمیشہ کے لیے حذف کرنا چاہتے ہیں؟`)) return;
        const txnSnap = await getDocs(query(collection(db, "transactions"), where("shopId", "==", id)));
        for (const t of txnSnap.docs) await deleteDoc(doc(db, "transactions", t.id));
        await deleteDoc(doc(db, "shops", id));
      });
    });
  });
}

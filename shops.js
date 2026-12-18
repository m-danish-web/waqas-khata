import { auth, db, waitForWrite } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection, addDoc, deleteDoc, doc, query, where, getDocs,
  onSnapshot, serverTimestamp, updateDoc, writeBatch
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const params = new URLSearchParams(window.location.search);
const areaId = params.get("areaId");
const areaName = params.get("areaName") || "تمام دکانیں";
document.getElementById("page-area-title").textContent = areaName;
const backFromShops = document.getElementById("back-from-shops");
if (backFromShops && !areaId) backFromShops.href = "index.html#open-menu";
const addShopForm = document.getElementById("add-shop-form");
const chooseAreaNote = document.getElementById("choose-area-note");
if (!areaId) { addShopForm.classList.add("hidden"); chooseAreaNote.classList.remove("hidden"); }
const shopNameInput = document.getElementById("shop-name");
const saveShopBtn = document.getElementById("save-shop-btn");
const shopsListEl = document.getElementById("shops-list");
const shopsCountEl = document.getElementById("shops-count");

onAuthStateChanged(auth, user => {
  if (!user) window.location.href = "index.html";
  else loadShops();
});
function esc(v) { return String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function showMenu(button) {
  const menu = button.parentElement.querySelector(".record-action-menu");
  document.querySelectorAll(".record-action-menu").forEach(el => { if (el !== menu) el.hidden = true; });
  menu.hidden = !menu.hidden;
}
document.addEventListener("click", e => {
  if (!e.target.closest(".record-actions")) document.querySelectorAll(".record-action-menu").forEach(el => el.hidden = true);
});
function requireOnline() {
  if (!navigator.onLine) { alert("مکمل ڈیلیٹ کرنے کے لیے انٹرنیٹ ضروری ہے۔"); return false; }
  return true;
}
async function deleteRefs(refs) {
  for (let i=0; i<refs.length; i+=400) {
    const batch=writeBatch(db);
    refs.slice(i,i+400).forEach(ref=>batch.delete(ref));
    await batch.commit();
  }
}
addShopForm.addEventListener("submit", async e => {
  e.preventDefault();
  const name = shopNameInput.value.trim();
  if (!areaId) { alert("پہلے علاقہ منتخب کریں، پھر اس علاقے میں دکان شامل کریں۔"); window.location.href = "areas.html"; return; }
  if (!name) return;
  saveShopBtn.disabled = true;
  try {
    await waitForWrite(addDoc(collection(db, "shops"), { name, areaId, areaName, balance: 0, createdAt: serverTimestamp() }));
    shopNameInput.value = "";
  } catch (err) { alert("مسئلہ: " + err.message); }
  finally { saveShopBtn.disabled = false; }
});

function loadShops() {
  const q = areaId ? query(collection(db, "shops"), where("areaId", "==", areaId)) : query(collection(db, "shops"));
  onSnapshot(q, snapshot => {
    shopsCountEl.textContent = `${snapshot.size} دکانیں`;
    if (snapshot.empty) { shopsListEl.innerHTML = '<p class="demo-note">ابھی کوئی دکان شامل نہیں ہوئی۔</p>'; return; }
    shopsListEl.innerHTML = "";
    snapshot.forEach(ds => {
      const shop = ds.data(), balance = Number(shop.balance || 0);
      const card = document.createElement("div");
      card.className = "area-card";
      card.innerHTML = `
        <a href="ledger.html?shopId=${encodeURIComponent(ds.id)}&shopName=${encodeURIComponent(shop.name || "")}&areaId=${encodeURIComponent(areaId || "")}&areaName=${encodeURIComponent(areaName)}" class="area-link">
          <div class="area-icon"><i class="fa-solid fa-store"></i></div>
          <div class="area-details"><h4>${esc(shop.name)}</h4>
            <small style="color:${balance > 0 ? '#dc2626' : '#15803d'};font-weight:700;">
              ${balance > 0 ? 'کل بقایا: Rs. ' + balance.toLocaleString("en-PK") : (balance < 0 ? 'ایڈوانس: Rs. ' + Math.abs(balance).toLocaleString("en-PK") : 'حساب کلیئر (Rs. 0)')}
            </small>
          </div>
        </a>
        <div class="record-actions">
          <button type="button" class="record-more-btn" aria-label="مزید اختیارات" title="مزید اختیارات"><i class="fa-solid fa-ellipsis-vertical"></i></button>
          <div class="record-action-menu" hidden>
            <button type="button" data-action="rename">نام تبدیل کریں</button>
            <button type="button" class="danger-action" data-action="delete">ڈیلیٹ کریں</button>
          </div>
        </div>`;
      card.querySelector(".record-more-btn").addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); showMenu(e.currentTarget); });
      card.querySelector('[data-action="rename"]').addEventListener("click", async () => {
        const next = prompt("دکان کا نیا نام لکھیں:", shop.name || "");
        if (next === null || !next.trim()) return;
        try { await waitForWrite(updateDoc(doc(db, "shops", ds.id), { name: next.trim() })); }
        catch (err) { alert("نام تبدیل نہیں ہو سکا: " + err.message); }
      });
      card.querySelector('[data-action="delete"]').addEventListener("click", async e => {
        if (!requireOnline()) return;
        if (!confirm(`کیا آپ واقعی "${shop.name}" اور اس کا مکمل کھاتا، تمام بل اور وصولیاں مستقل حذف کرنا چاہتے ہیں؟`)) return;
        const btn=e.currentTarget; btn.disabled=true;
        try {
          const [tx, cols] = await Promise.all([
            getDocs(query(collection(db,"transactions"),where("shopId","==",ds.id))),
            getDocs(query(collection(db,"shop_collections"),where("shopId","==",ds.id)))
          ]);
          const refs=[doc(db,"shops",ds.id), ...tx.docs.map(d=>doc(db,"transactions",d.id)), ...cols.docs.map(d=>doc(db,"shop_collections",d.id))];
          await deleteRefs(refs);
        } catch(err) { btn.disabled=false; alert("دکان حذف نہیں ہو سکی: "+(err.message||err)); }
      });
      shopsListEl.appendChild(card);
    });
  }, err => { shopsListEl.textContent = "دکانیں دستیاب نہیں: " + err.message; });
}
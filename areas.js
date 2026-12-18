import { auth, db, waitForWrite } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection, addDoc, deleteDoc, doc, query, orderBy, onSnapshot,
  serverTimestamp, getDocs, where, updateDoc, writeBatch
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = (id) => document.getElementById(id);
const addAreaForm = $("add-area-form");
const areaNameInput = $("area-name");
const saveAreaBtn = $("save-area-btn");
const areasListEl = $("areas-list");
const areasCountEl = $("areas-count");

onAuthStateChanged(auth, (user) => {
  if (!user) window.location.href = "index.html";
  else loadAreas();
});

addAreaForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = areaNameInput.value.trim();
  if (!name) return;
  saveAreaBtn.disabled = true;
  try {
    await waitForWrite(addDoc(collection(db, "areas"), { name, createdAt: serverTimestamp() }));
    areaNameInput.value = "";
  } catch (err) { alert("مسئلہ: " + err.message); }
  finally { saveAreaBtn.disabled = false; }
});

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
}
function requireOnline() {
  if (!navigator.onLine) {
    alert("مکمل ڈیلیٹ کرنے کے لیے انٹرنیٹ ضروری ہے۔ براہِ کرم نیٹ آن کرکے دوبارہ کوشش کریں۔");
    return false;
  }
  return true;
}
async function deleteReferences(refs) {
  for (let i = 0; i < refs.length; i += 400) {
    const batch = writeBatch(db);
    refs.slice(i, i + 400).forEach(ref => batch.delete(ref));
    await batch.commit();
  }
}
function showMenu(button) {
  const menu = button.parentElement.querySelector(".record-action-menu");
  document.querySelectorAll(".record-action-menu").forEach(el => { if (el !== menu) el.hidden = true; });
  menu.hidden = !menu.hidden;
}
document.addEventListener("click", e => {
  if (!e.target.closest(".record-actions")) {
    document.querySelectorAll(".record-action-menu").forEach(el => el.hidden = true);
  }
});

function loadAreas() {
  onSnapshot(query(collection(db, "areas"), orderBy("createdAt", "desc")), snapshot => {
    areasCountEl.textContent = `${snapshot.size} علاقے`;
    if (snapshot.empty) { areasListEl.innerHTML = '<p class="demo-note">ابھی کوئی علاقہ شامل نہیں ہوا۔</p>'; return; }
    areasListEl.innerHTML = "";
    snapshot.forEach(ds => {
      const area = ds.data();
      const card = document.createElement("div");
      card.className = "area-card";
      card.innerHTML = `
        <a href="shops.html?areaId=${encodeURIComponent(ds.id)}&areaName=${encodeURIComponent(area.name || "")}" class="area-link">
          <div class="area-icon"><i class="fa-solid fa-location-dot"></i></div>
          <div class="area-details"><h4>${escapeHtml(area.name)}</h4><small>دکانیں دیکھنے کے لیے کلک کریں</small></div>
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
        const next = prompt("نئے علاقے کا نام لکھیں:", area.name || "");
        if (next === null || !next.trim()) return;
        if (!navigator.onLine) { alert("علاقے کا نام اور اس سے منسلک دکانوں کے نام اپ ڈیٹ کرنے کے لیے انٹرنیٹ ضروری ہے۔"); return; }
        try {
          await waitForWrite(updateDoc(doc(db, "areas", ds.id), { name: next.trim() }));
          const linkedShops = await getDocs(query(collection(db, "shops"), where("areaId", "==", ds.id)));
          for (let i=0; i<linkedShops.docs.length; i+=400) {
            const batch=writeBatch(db);
            linkedShops.docs.slice(i,i+400).forEach(shop=>batch.update(doc(db,"shops",shop.id),{areaName:next.trim()}));
            await batch.commit();
          }
        }
        catch (err) { alert("نام تبدیل نہیں ہو سکا: " + err.message); }
      });
      card.querySelector('[data-action="delete"]').addEventListener("click", async () => {
        if (!requireOnline()) return;
        if (!confirm(`کیا آپ واقعی "${area.name}" اور اس علاقے کی تمام دکانیں، بل، وصولیاں اور مکمل کھاتے مستقل حذف کرنا چاہتے ہیں؟ یہ عمل واپس نہیں ہوگا۔`)) return;
        const deleteBtn = card.querySelector('[data-action="delete"]');
        deleteBtn.disabled = true;
        try {
          const shopSnap = await getDocs(query(collection(db, "shops"), where("areaId", "==", ds.id)));
          const refs = [doc(db, "areas", ds.id)];
          for (const shop of shopSnap.docs) {
            refs.push(doc(db, "shops", shop.id));
            const [tx, collections] = await Promise.all([
              getDocs(query(collection(db, "transactions"), where("shopId", "==", shop.id))),
              getDocs(query(collection(db, "shop_collections"), where("shopId", "==", shop.id)))
            ]);
            tx.docs.forEach(d => refs.push(doc(db, "transactions", d.id)));
            collections.docs.forEach(d => refs.push(doc(db, "shop_collections", d.id)));
          }
          await deleteReferences(refs);
        } catch (err) {
          deleteBtn.disabled = false;
          alert("علاقہ اور اس کا ڈیٹا حذف نہیں ہو سکا: " + (err.message || err));
        }
      });
      areasListEl.appendChild(card);
    });
  }, err => { areasListEl.textContent = "علاقے دستیاب نہیں: " + err.message; });
}
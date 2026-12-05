import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, addDoc, deleteDoc, doc, query, orderBy, onSnapshot, serverTimestamp, getDocs, where, updateDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const addAreaForm = document.getElementById("add-area-form");
const areaNameInput = document.getElementById("area-name");
const saveAreaBtn = document.getElementById("save-area-btn");
const areasListEl = document.getElementById("areas-list");
const areasCountEl = document.getElementById("areas-count");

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
    await addDoc(collection(db, "areas"), { name, createdAt: serverTimestamp() });
    areaNameInput.value = "";
  } catch (err) {
    alert("مسئلہ: " + err.message);
  } finally {
    saveAreaBtn.disabled = false;
  }
});

function loadAreas() {
  onSnapshot(query(collection(db, "areas"), orderBy("createdAt", "desc")), (snapshot) => {
    areasCountEl.textContent = `${snapshot.size} علاقے`;
    if (snapshot.empty) {
      areasListEl.innerHTML = `<p class="demo-note">ابھی کوئی علاقہ شامل نہیں ہوا۔</p>`;
      return;
    }
    areasListEl.innerHTML = "";
    snapshot.forEach((docSnap) => {
      const area = docSnap.data();
      const card = document.createElement("div");
      card.className = "area-card";
      card.innerHTML = `
        <a href="shops.html?areaId=${docSnap.id}&areaName=${encodeURIComponent(area.name)}" class="area-link">
          <div class="area-icon"><i class="fa-solid fa-location-dot"></i></div>
          <div class="area-details">
            <h4>${area.name}</h4>
            <small>دکانیں دیکھنے کے لیے کلک کریں</small>
          </div>
        </a>
        <button class="btn-delete-icon area-delete-btn" data-id="${docSnap.id}" data-name="${area.name}" title="علاقہ حذف کریں"><i class="fa-solid fa-trash"></i></button>`;
      areasListEl.appendChild(card);
    });
    areasListEl.querySelectorAll(".area-delete-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.id;
        const name = btn.dataset.name;
        if (!confirm(`کیا آپ علاقہ "${name}" حذف کرنا چاہتے ہیں؟ اس علاقے کی دکانیں حذف نہیں ہوں گی بلکہ تمام دکانوں میں منتقل ہو جائیں گی۔`)) return;
        try {
          const shopSnap = await getDocs(query(collection(db, "shops"), where("areaId", "==", id)));
          for (const shopDoc of shopSnap.docs) {
            await updateDoc(doc(db, "shops", shopDoc.id), { areaId: "general", areaName: "غیر مختص علاقہ" });
          }
          await deleteDoc(doc(db, "areas", id));
        } catch (err) {
          alert("علاقہ حذف نہیں ہو سکا: " + err.message);
        }
      });
    });
  });
}

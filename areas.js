import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, addDoc, query, orderBy, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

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
        </a>`;
      areasListEl.appendChild(card);
    });
  });
}

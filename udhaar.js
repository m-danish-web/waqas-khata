import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, addDoc, deleteDoc, doc, query, where, getDocs, orderBy, onSnapshot, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const form = document.getElementById("add-udhaar-person-form");
const nameInput = document.getElementById("person-name");
const saveBtn = document.getElementById("save-person-btn");
const listEl = document.getElementById("persons-list");
const countEl = document.getElementById("persons-count");

onAuthStateChanged(auth, (user) => {
  if (!user) window.location.href = "index.html";
  else loadPersons();
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = nameInput.value.trim();
  if (!name) return;
  saveBtn.disabled = true;
  try {
    await addDoc(collection(db, "udhaar_persons"), { name, balance: 0, createdAt: serverTimestamp() });
    nameInput.value = "";
  } catch (err) {
    alert("مسئلہ: " + err.message);
  } finally {
    saveBtn.disabled = false;
  }
});

function loadPersons() {
  onSnapshot(query(collection(db, "udhaar_persons"), orderBy("createdAt", "desc")), (snapshot) => {
    countEl.textContent = `${snapshot.size} افراد`;
    if (snapshot.empty) {
      listEl.innerHTML = `<p class="demo-note">ابھی کسی کا نام درج نہیں ہوا۔</p>`;
      return;
    }
    listEl.innerHTML = "";
    snapshot.forEach((docSnap) => {
      const p = docSnap.data();
      const bal = Number(p.balance || 0);
      const card = document.createElement("div");
      card.className = "area-card";
      card.innerHTML = `
        <a href="udhaar-ledger.html?personId=${docSnap.id}&personName=${encodeURIComponent(p.name)}" class="area-link">
          <div class="area-icon" style="background:#f3e8ff; color:#7c3aed;"><i class="fa-solid fa-user"></i></div>
          <div class="area-details">
            <h4>${p.name}</h4>
            <small style="color:${bal > 0 ? '#dc2626' : '#15803d'}; font-weight:700;">
              باقی ادھار: Rs. ${bal.toLocaleString("en-PK")}
            </small>
          </div>
        </a>
        <button class="btn-delete-icon" data-id="${docSnap.id}" data-name="${p.name}">
          <i class="fa-solid fa-trash"></i>
        </button>`;
      listEl.appendChild(card);
    });

    document.querySelectorAll(".btn-delete-icon").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-id");
        const name = btn.getAttribute("data-name");
        if (!confirm(`کیا آپ "${name}" اور ان کا پورا ادھار کھاتا حذف کرنا چاہتے ہیں؟`)) return;
        const txns = await getDocs(query(collection(db, "udhaar_transactions"), where("personId", "==", id)));
        for (const t of txns.docs) await deleteDoc(doc(db, "udhaar_transactions", t.id));
        await deleteDoc(doc(db, "udhaar_persons", id));
      });
    });
  });
}

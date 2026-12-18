import { auth, db, waitForWrite } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection, addDoc, deleteDoc, doc, query, where, getDocs,
  orderBy, onSnapshot, serverTimestamp, updateDoc, writeBatch
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const form = document.getElementById("add-udhaar-person-form");
const nameInput = document.getElementById("person-name");
const saveBtn = document.getElementById("save-person-btn");
const listEl = document.getElementById("persons-list");
const countEl = document.getElementById("persons-count");

onAuthStateChanged(auth, user => {
  if (!user) window.location.href = "index.html";
  else loadPersons();
});
function esc(v) { return String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function showMenu(button) {
  const menu=button.parentElement.querySelector(".record-action-menu");
  document.querySelectorAll(".record-action-menu").forEach(el=>{if(el!==menu)el.hidden=true;});
  menu.hidden=!menu.hidden;
}
document.addEventListener("click",e=>{if(!e.target.closest(".record-actions"))document.querySelectorAll(".record-action-menu").forEach(el=>el.hidden=true);});

form.addEventListener("submit", async e => {
  e.preventDefault();
  const name=nameInput.value.trim(); if(!name)return;
  saveBtn.disabled=true;
  try { await waitForWrite(addDoc(collection(db,"udhaar_persons"),{name,balance:0,createdAt:serverTimestamp()})); nameInput.value=""; }
  catch(err){alert("مسئلہ: "+err.message);}
  finally{saveBtn.disabled=false;}
});

function loadPersons() {
  onSnapshot(query(collection(db,"udhaar_persons"),orderBy("createdAt","desc")),snapshot=>{
    countEl.textContent=`${snapshot.size} افراد`;
    if(snapshot.empty){listEl.innerHTML='<p class="demo-note">ابھی کسی کا نام درج نہیں ہوا۔</p>';return;}
    listEl.innerHTML="";
    snapshot.forEach(ds=>{
      const person=ds.data(), balance=Number(person.balance||0);
      const card=document.createElement("div"); card.className="area-card";
      card.innerHTML=`
        <a href="udhaar-ledger.html?personId=${encodeURIComponent(ds.id)}&personName=${encodeURIComponent(person.name||"")}" class="area-link">
          <div class="area-icon" style="background:#f3e8ff;color:#7c3aed;"><i class="fa-solid fa-user"></i></div>
          <div class="area-details"><h4>${esc(person.name)}</h4>
            <small style="color:${balance>0?'#dc2626':'#15803d'};font-weight:700;">باقی ادھار: Rs. ${balance.toLocaleString("en-PK")}</small>
          </div>
        </a>
        <div class="record-actions">
          <button type="button" class="record-more-btn" aria-label="مزید اختیارات"><i class="fa-solid fa-ellipsis-vertical"></i></button>
          <div class="record-action-menu" hidden>
            <button type="button" data-action="rename">نام تبدیل کریں</button>
            <button type="button" class="danger-action" data-action="delete">ڈیلیٹ کریں</button>
          </div>
        </div>`;
      card.querySelector(".record-more-btn").addEventListener("click",e=>{e.preventDefault();e.stopPropagation();showMenu(e.currentTarget);});
      card.querySelector('[data-action="rename"]').addEventListener("click",async()=>{
        const next=prompt("نیا نام لکھیں:",person.name||"");
        if(next===null||!next.trim())return;
        try{await waitForWrite(updateDoc(doc(db,"udhaar_persons",ds.id),{name:next.trim()}));}
        catch(err){alert("نام تبدیل نہیں ہو سکا: "+err.message);}
      });
      card.querySelector('[data-action="delete"]').addEventListener("click",async e=>{
        if(!navigator.onLine){alert("مکمل کھاتا حذف کرنے کے لیے انٹرنیٹ ضروری ہے۔");return;}
        if(!confirm(`کیا آپ واقعی "${person.name}" اور ان کا پورا ادھار کھاتا حذف کرنا چاہتے ہیں؟`))return;
        const btn=e.currentTarget;btn.disabled=true;
        try{
          const txns=await getDocs(query(collection(db,"udhaar_transactions"),where("personId","==",ds.id)));
          for(let i=0;i<txns.docs.length;i+=400){
            const batch=writeBatch(db);
            txns.docs.slice(i,i+400).forEach(t=>batch.delete(doc(db,"udhaar_transactions",t.id)));
            await batch.commit();
          }
          await waitForWrite(deleteDoc(doc(db,"udhaar_persons",ds.id)));
        }catch(err){btn.disabled=false;alert("کھاتا حذف نہیں ہو سکا: "+(err.message||err));}
      });
      listEl.appendChild(card);
    });
  },err=>{listEl.textContent="افراد دستیاب نہیں: "+err.message;});
}
import { auth, db, waitForWrite } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection, addDoc, doc, updateDoc, deleteDoc, onSnapshot, query,
  orderBy, serverTimestamp, getDocs, writeBatch
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const $ = id => document.getElementById(id);
let stopCommittees = null, stopMembers = null, activeCommittee = null, activeData = null, activeMembers = [];
let selectedMonth = "";
let showAllRecipients = false;

onAuthStateChanged(auth, user => {
  if (!user) location.href = "index.html";
  else loadCommittees();
});

function money(n) { return Number(n || 0).toLocaleString("en-PK"); }
document.addEventListener("click", event => {
  if (!event.target.closest(".record-actions")) {
    document.querySelectorAll(".record-action-menu").forEach(menu => menu.hidden = true);
  }
});
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function dateOnly(s) { return new Date(`${s}T00:00:00`); }
function iso(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
function addMonthsClamped(base, months) {
  const year = base.getFullYear(), month = base.getMonth() + months;
  const lastDay = new Date(year, month + 1, 0).getDate();
  return new Date(year, month, Math.min(base.getDate(), lastDay));
}
function getCycles(start, end) {
  const result = [], first = dateOnly(start), last = dateOnly(end);
  for (let i = 0; i < 240; i++) {
    const begin = addMonthsClamped(first, i);
    if (begin > last) break;
    const next = addMonthsClamped(first, i+1);
    const finish = new Date(next.getFullYear(), next.getMonth(), next.getDate()-1);
    const actualEnd = finish > last ? last : finish;
    result.push({key: iso(begin).slice(0,7), start: iso(begin), end: iso(actualEnd),
      label: begin.toLocaleDateString("ur-PK",{month:"long"})});
    if (actualEnd >= last) break;
  }
  return result;
}
function showCreate(show) {
  $("create-panel").hidden = !show;
  $("show-create").hidden = show;
}
$("show-create").addEventListener("click", () => showCreate(true));
$("cancel-create").addEventListener("click", () => showCreate(false));
$("c-amount").addEventListener("input", updateTotal);
$("c-count").addEventListener("input", updateTotal);
function updateTotal() {
  $("c-total").textContent = `کل کمیٹی کی رقم: Rs. ${money((+$("c-amount").value||0)*(+$("c-count").value||0))}`;
}
$("committee-form").addEventListener("submit", async e => {
  e.preventDefault();
  const title=$("c-title").value.trim(), amount=+$("c-amount").value, memberCount=+$("c-count").value;
  const startDate=$("c-start").value, endDate=$("c-end").value;
  if (!title || amount<=0 || memberCount<1 || !startDate || !endDate || endDate<startDate)
    return alert("تمام تفصیلات درست درج کریں۔");
  const cycles=getCycles(startDate,endDate);
  if (!cycles.length || cycles.length>240) return alert("تاریخوں کا دورانیہ درست نہیں۔");
  const btn=$("c-save"); btn.disabled=true;
  try {
    await waitForWrite(addDoc(collection(db,"committees"), {
      title, amount, memberCount, startDate, endDate, months:cycles.length,
      total:amount*memberCount, recipientName:"", committeeTaken:false, notTaken:false,
      createdAt:serverTimestamp()
    }));
    e.target.reset(); updateTotal(); showCreate(false);
    alert("کمیٹی کامیابی سے رجسٹر ہو گئی۔");
  } catch(err) { alert("کمیٹی محفوظ نہیں ہو سکی: "+err.message); }
  finally { btn.disabled=false; }
});

function loadCommittees() {
  if (stopCommittees) stopCommittees();
  stopCommittees=onSnapshot(query(collection(db,"committees"),orderBy("createdAt","desc")), snap=>{
    const list=$("committee-list"); list.innerHTML="";
    if(snap.empty){list.textContent="ابھی کوئی کمیٹی موجود نہیں۔";return;}
    snap.forEach(ds=>{
      const c=ds.data(), folder=document.createElement("button");
      folder.type="button"; folder.className="committee-folder";
      folder.innerHTML=`<span class="folder-icon committee-icon"><i class="fa-solid fa-people-group"></i></span><span class="folder-copy"><b>${esc(c.title)}</b><small>فی ممبر: Rs. ${money(c.amount)} | ممبران: ${c.memberCount} | کل رقم: Rs. ${money(c.total)}</small></span><i class="fa-solid fa-chevron-left"></i>`;
      folder.addEventListener("click",()=>openCommittee(ds.id,c));
      const row=document.createElement("div");
      row.className="committee-list-row";
      row.append(folder);
      const actions=document.createElement("div");
      actions.className="record-actions";
      actions.innerHTML=`<button type="button" class="record-more-btn" aria-label="مزید اختیارات"><i class="fa-solid fa-ellipsis-vertical"></i></button>
        <div class="record-action-menu" hidden>
          <button type="button" data-action="rename">نام تبدیل کریں</button>
          <button type="button" class="danger-action" data-action="delete">ڈیلیٹ کریں</button>
        </div>`;
      actions.querySelector(".record-more-btn").onclick=(event)=>{
        event.preventDefault(); event.stopPropagation();
        const menu=actions.querySelector(".record-action-menu");
        document.querySelectorAll(".record-action-menu").forEach(el=>{if(el!==menu)el.hidden=true;});
        menu.hidden=!menu.hidden;
      };
      actions.querySelector('[data-action="rename"]').onclick=async()=>{
        const next=prompt("کمیٹی کا نیا نام لکھیں:",c.title||"");
        if(next===null||!next.trim())return;
        try{await waitForWrite(updateDoc(doc(db,"committees",ds.id),{title:next.trim()}));}
        catch(err){alert("کمیٹی کا نام تبدیل نہیں ہو سکا: "+err.message);}
      };
      actions.querySelector('[data-action="delete"]').onclick=async(event)=>{
        event.preventDefault(); event.stopPropagation();
        if(!navigator.onLine){alert("کمیٹی کا مکمل ریکارڈ حذف کرنے کے لیے انٹرنیٹ ضروری ہے۔");return;}
        if(!confirm(`کیا آپ "${c.title}" اور اس کے تمام ممبران کا ریکارڈ مستقل حذف کرنا چاہتے ہیں؟ یہ عمل واپس نہیں ہو سکے گا۔`)) return;
        const del=event.currentTarget;del.disabled=true;
        try {
          const membersSnap=await getDocs(collection(db,"committees",ds.id,"members"));
          for(let i=0;i<membersSnap.docs.length;i+=400){
            const batchRefs=membersSnap.docs.slice(i,i+400);
            const batch=writeBatch(db);
            batchRefs.forEach(memberDoc=>batch.delete(doc(db,"committees",ds.id,"members",memberDoc.id)));
            await batch.commit();
          }
          await waitForWrite(deleteDoc(doc(db,"committees",ds.id)));
        } catch(err) {
          del.disabled=false;
          alert("کمیٹی حذف نہیں ہو سکی: "+(err.message||err));
        }
      };
      row.append(actions);
      list.append(row);
    });
  },err=>{$("committee-list").textContent="کمیٹیاں لوڈ نہیں ہو سکیں: "+err.message;});
}

async function openCommittee(id,c) {
  activeCommittee=id; activeData=c; selectedMonth=""; showAllRecipients=false;
  $("committee-home").hidden=true; $("committee-detail").hidden=false;
  const cycles=getCycles(c.startDate,c.endDate);
  $("committee-detail").innerHTML=`<button id="back-committees" class="committee-btn"><i class="fa-solid fa-arrow-right"></i> تمام کمیٹیاں</button>
  <h3 class="committee-page-title">${esc(c.title)}</h3>
  <section class="committee-card">
    <h3 class="committee-section-heading">ممبر شامل کریں</h3>
    <form id="member-form" class="committee-form"><label for="member-name">ممبر کا نام</label><input id="member-name" required placeholder="ممبر کا نام"><button type="submit" class="committee-btn" id="add-member">ممبر شامل کریں</button></form>
    <p id="member-count-note" class="demo-note"></p>
  </section>
  <section class="committee-card">
    <h3 class="committee-section-heading">ماہانہ کمیٹی کا حساب</h3>
    <div id="committee-recipient-order" class="committee-recipient-order"></div>
    <div class="committee-month-select-row" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
      <button type="button" id="month-picker-toggle" class="committee-btn">مہینہ منتخب کریں</button>
      <strong id="selected-month-label" style="color:#14532d;"></strong>
    </div>
    <div id="month-tabs" class="committee-month-tabs" hidden></div>
    <div id="monthly-table"></div>
  </section>
  <section class="committee-card" id="recipient-panel">
    <h3 class="committee-section-heading">کمیٹی وصول کرنے کی تفصیل</h3>
    <div id="recipient-controls"></div>
  </section>`;
  $("back-committees").onclick=closeCommittee;
  $("member-form").onsubmit=addMember;
  const monthTabs=$("month-tabs");
  const monthToggle=$("month-picker-toggle");
  monthTabs.innerHTML=cycles.map(x=>`<button type="button" class="committee-month-tab" data-month="${x.key}">${esc(x.label)} ${x.key.slice(0,4)}</button>`).join("");
  monthToggle.onclick=()=>{ monthTabs.hidden=!monthTabs.hidden; };
  monthTabs.querySelectorAll("button").forEach(btn=>btn.onclick=()=>{
    selectedMonth=btn.dataset.month;
    const chosen=cycles.find(x=>x.key===selectedMonth);
    monthToggle.textContent="مہینہ منتخب کریں";
    $("selected-month-label").textContent=chosen ? `${chosen.label} (${selectedMonth.slice(0,4)})` : "";
    monthTabs.hidden=true;
    renderMonthlyTable();
  });
  if(cycles.length){
    selectedMonth=cycles[0].key;
    monthToggle.textContent="مہینہ منتخب کریں";
    $("selected-month-label").textContent=`${cycles[0].label} (${selectedMonth.slice(0,4)})`;
  }
  if(stopMembers)stopMembers();
  stopMembers=onSnapshot(query(collection(db,"committees",id,"members"),orderBy("createdAt","asc")),snap=>{
    activeMembers=snap.docs.map(d=>({id:d.id,...d.data()}));
    $("member-count-note").textContent=`شامل ممبران: ${activeMembers.length} / ${c.memberCount}`;
    renderRecipientOrder(cycles);
    renderMonthlyTable();
  },err=>{$("monthly-table").textContent="ممبران لوڈ نہیں ہو سکے: "+err.message;});
}
function renderRecipientOrder(cycles) {
  const host=$("committee-recipient-order");
  if(!host || !activeData)return;
  const records=activeData.monthlyRecords||{};
  const recipients=cycles.map(cycle=>({
    month:cycle.label,
    year:cycle.key.slice(0,4),
    name:(records[cycle.key]||{}).recipientName
  })).filter(item=>item.name);
  if(!recipients.length){host.innerHTML="";return;}
  const shown=showAllRecipients?recipients:recipients.slice(0,3);
  host.innerHTML=`
    <div class="recipient-order-heading">کمیٹی لینے والوں کی ترتیب</div>
    <div class="recipient-order-grid">
      ${shown.map((item,index)=>`<div class="recipient-order-item"><b>${index+1}</b><span>${esc(item.name)}</span></div>`).join("")}
    </div>
    ${recipients.length>3?`<button type="button" class="committee-btn recipient-more-btn" id="recipient-more-toggle">${showAllRecipients?"مختصر کریں":"مزید دیکھیں"}</button>`:""}`;
  const toggle=$("recipient-more-toggle");
  if(toggle)toggle.onclick=()=>{showAllRecipients=!showAllRecipients;renderRecipientOrder(cycles);};
}

async function addMember(e) {
  e.preventDefault();
  if(activeMembers.length>=Number(activeData.memberCount)) return alert("اس کمیٹی کے تمام ممبران شامل ہو چکے ہیں۔");
  const name=$("member-name").value.trim(); if(!name)return;
  const btn=$("add-member");btn.disabled=true;
  try {
    await waitForWrite(addDoc(collection(db,"committees",activeCommittee,"members"),{name,payments:{},createdAt:serverTimestamp()}));
    $("member-name").value="";
  } catch(err){alert("ممبر شامل نہیں ہو سکا: "+err.message);}
  finally{btn.disabled=false;}
}
function renderMonthlyTable() {
  const host=$("monthly-table"); if(!host || !activeData)return;
  const cycle=getCycles(activeData.startDate,activeData.endDate).find(x=>x.key===selectedMonth);
  if(!cycle){host.textContent="مہینے کا ریکارڈ دستیاب نہیں۔";return;}
  const allCycles = getCycles(activeData.startDate, activeData.endDate);
  const records = activeData.monthlyRecords || {};
  const record=records[cycle.key]||{};
  const recipientPanel=$("recipient-controls");
  const recipientLocked=!!record.recipientName;
  const taken=!!record.committeeTaken, notTaken=!!record.notTaken;

  if(recipientPanel){
    if(recipientLocked){
      recipientPanel.innerHTML=`
        <p class="recipient-fixed">اس مہینے کمیٹی لینے والا: <b>${esc(record.recipientName)}</b></p>
        <div class="committee-status">
          ${taken
            ? `<span class="status-taken">✓ کمیٹی لے لی (مستقل محفوظ)</span>`
            : `<button type="button" id="mark-taken" class="committee-btn">✓ کمیٹی لے لی</button>`}
          ${taken ? "" : `<button type="button" id="mark-not-taken" class="committee-btn not-taken-btn" style="${notTaken?'outline:3px solid #fecaca;':''}">✕ ابھی تک نہیں لی</button>`}
        </div>`;
      if(!taken){
        $("mark-taken").onclick=async()=>{
          if(!confirm("کیا کمیٹی وصول ہو گئی؟ اس کے بعد ✓ مستقل محفوظ رہے گا۔"))return;
          try{
            await waitForWrite(updateDoc(doc(db,"committees",activeCommittee),{
              [`monthlyRecords.${cycle.key}.committeeTaken`]:true,
              [`monthlyRecords.${cycle.key}.notTaken`]:false
            }));
            activeData.monthlyRecords=activeData.monthlyRecords||{};
            activeData.monthlyRecords[cycle.key]={...(activeData.monthlyRecords[cycle.key]||{}),committeeTaken:true,notTaken:false};
            renderMonthlyTable();
          }catch(err){alert("اسٹیٹس محفوظ نہیں ہوا: "+err.message);}
        };
        $("mark-not-taken").onclick=async()=>{
          try{
            await waitForWrite(updateDoc(doc(db,"committees",activeCommittee),{[`monthlyRecords.${cycle.key}.notTaken`]:true}));
            activeData.monthlyRecords=activeData.monthlyRecords||{};
            activeData.monthlyRecords[cycle.key]={...(activeData.monthlyRecords[cycle.key]||{}),notTaken:true};
            renderMonthlyTable();
          }catch(err){alert("اسٹیٹس محفوظ نہیں ہوا: "+err.message);}
        };
      }
    } else {
      // جس ممبر کا نام کسی دوسرے مہینے میں کمیٹی وصول کرنے کے لیے محفوظ ہو چکا ہو، وہ دوبارہ منتخب نہیں ہو سکتا۔
      const usedMemberIds = new Set();
      const usedNames = new Set();
      allCycles.forEach(otherCycle=>{
        if(otherCycle.key===cycle.key)return;
        const otherRecord=records[otherCycle.key]||{};
        if(otherRecord.recipientMemberId) usedMemberIds.add(otherRecord.recipientMemberId);
        if(otherRecord.recipientName) usedNames.add(otherRecord.recipientName.trim());
      });
      const availableMembers=activeMembers.filter(m=>
        !usedMemberIds.has(m.id) && !usedNames.has(String(m.name||"").trim())
      );
      recipientPanel.innerHTML=`
        <label for="recipient-member-input">کمیٹی لینے والے ممبر کا نام</label>
        <input id="recipient-member-input" class="committee-wide-input" list="recipient-member-options" placeholder="نام لکھیں یا فہرست سے منتخب کریں" autocomplete="off">
        <datalist id="recipient-member-options">
          ${availableMembers.map(m=>`<option value="${esc(m.name)}"></option>`).join("")}
        </datalist>
        <button type="button" id="save-recipient" class="committee-btn">نام محفوظ کریں</button>
        ${availableMembers.length<activeMembers.length?'<p class="demo-note">جو ممبر پہلے کسی دوسرے مہینے میں کمیٹی لے چکا ہے، وہ یہاں دوبارہ منتخب نہیں ہو سکتا۔</p>':""}`;
      $("save-recipient").onclick=async()=>{
        const chosenName=$("recipient-member-input").value.trim();
        const member=availableMembers.find(m=>String(m.name||"").trim()===chosenName);
        if(!member)return alert("فہرست سے دستیاب ممبر کا درست نام منتخب کریں۔");
        try{
          await waitForWrite(updateDoc(doc(db,"committees",activeCommittee),{
            [`monthlyRecords.${cycle.key}.recipientName`]:member.name,
            [`monthlyRecords.${cycle.key}.recipientMemberId`]:member.id
          }));
          activeData.monthlyRecords=activeData.monthlyRecords||{};
          activeData.monthlyRecords[cycle.key]={...(activeData.monthlyRecords[cycle.key]||{}),recipientName:member.name,recipientMemberId:member.id};
          renderRecipientOrder(allCycles);
          renderMonthlyTable();
        }catch(err){alert("نام محفوظ نہیں ہو سکا: "+err.message);}
      };
    }
  }
  if(!activeMembers.length){host.textContent="پہلے ممبران شامل کریں۔";return;}
  host.innerHTML=`<div class="committee-table-wrap"><table class="committee-table member-table"><thead><tr><th>مہینہ</th><th>نام</th><th>کل رقم</th><th>وصول</th><th>بقایا</th><th>بقایا وصول</th></tr></thead><tbody>
  ${activeMembers.map(m=>{const paid=Number((m.payments||{})[cycle.key]||0),due=Math.max(0,Number(activeData.amount)-paid),complete=due===0;
  return `<tr><td>${esc(cycle.label)}</td><td class="committee-member-name-cell">
  <div class="committee-member-name-line">
    <span class="committee-member-name">${esc(m.name)}</span>
    <div class="member-record-actions"><button type="button" class="member-more-btn" aria-label="ممبر کے اختیارات"><i class="fa-solid fa-ellipsis-vertical"></i></button><div class="record-action-menu member-action-popup" hidden><button type="button" data-member-action="rename" data-member="${m.id}">نام تبدیل کریں</button><button type="button" class="danger-action" data-member-action="delete" data-member="${m.id}">ڈیلیٹ کریں</button></div></div>
  </div></td><td>Rs. ${money(activeData.amount)}</td><td class="received-cell">Rs. ${money(paid)}</td><td class="${complete?'complete-cell':'pending-cell'}">Rs. ${money(due)}</td><td><button class="committee-btn receive-btn" data-member="${m.id}" ${complete?'disabled':''}>${complete?'مکمل ✓':'+'}</button></td></tr>`;}).join("")}
  </tbody></table></div>`;
  host.querySelectorAll(".member-more-btn").forEach(btn=>btn.onclick=(event)=>{
    event.stopPropagation();
    const menu=btn.parentElement.querySelector(".member-action-popup");
    host.querySelectorAll(".member-action-popup").forEach(el=>{if(el!==menu)el.hidden=true;});
    if(!menu.hidden){menu.hidden=true;return;}
    menu.hidden=false;
    menu.style.position="fixed";
    menu.style.zIndex="99999";
    menu.style.width="150px";
    menu.style.left="8px";
    menu.style.top="8px";
    const rect=btn.getBoundingClientRect();
    const menuHeight=menu.offsetHeight||90;
    const menuWidth=menu.offsetWidth||150;
    menu.style.right="auto";
    menu.style.bottom="auto";
    menu.style.left=Math.max(8,rect.left-menuWidth-6)+"px";
    const isLast=!btn.closest("tr").nextElementSibling;
    const openUp=isLast||rect.top+menuHeight>window.innerHeight-90;
    menu.style.top=Math.max(8,openUp?rect.bottom-menuHeight:rect.top)+"px";
    window.addEventListener("scroll",()=>{menu.hidden=true;},{capture:true,once:true});
  });
  host.querySelectorAll(".receive-btn:not(:disabled)").forEach(btn=>btn.onclick=()=>receivePayment(btn.dataset.member,cycle));
  host.querySelectorAll("[data-member-action='rename']").forEach(btn=>btn.onclick=async()=>{
    const member=activeMembers.find(m=>m.id===btn.dataset.member);if(!member)return;
    const next=prompt("ممبر کا نیا نام لکھیں:",member.name||"");
    if(next===null||!next.trim())return;
    try{
      const updatedName=next.trim();
      await waitForWrite(updateDoc(doc(db,"committees",activeCommittee,"members",member.id),{name:updatedName}));
      const changes={};
      const records=activeData.monthlyRecords||{};
      getCycles(activeData.startDate,activeData.endDate).forEach(cycle=>{
        const record=records[cycle.key]||{};
        if(record.recipientMemberId===member.id){
          changes[`monthlyRecords.${cycle.key}.recipientName`]=updatedName;
          records[cycle.key]={...record,recipientName:updatedName};
        }
      });
      if(Object.keys(changes).length)await waitForWrite(updateDoc(doc(db,"committees",activeCommittee),changes));
      activeData.monthlyRecords=records;
      renderRecipientOrder(getCycles(activeData.startDate,activeData.endDate));
    } catch(err){alert("ممبر کا نام تبدیل نہیں ہو سکا: "+err.message);}
  });
  host.querySelectorAll("[data-member-action='delete']").forEach(btn=>btn.onclick=async()=>{
    const member=activeMembers.find(m=>m.id===btn.dataset.member);if(!member)return;
    if(!navigator.onLine){alert("ممبر کا مکمل ریکارڈ حذف کرنے کے لیے انٹرنیٹ ضروری ہے۔");return;}
    if(!confirm(`کیا آپ واقعی "${member.name}" اور اس کی کمیٹی کی تمام ادائیگیاں حذف کرنا چاہتے ہیں؟`))return;
    try{
      const changes={};
      const records=activeData.monthlyRecords||{};
      getCycles(activeData.startDate,activeData.endDate).forEach(cycle=>{
        const record=records[cycle.key]||{};
        if(record.recipientMemberId===member.id){
          changes[`monthlyRecords.${cycle.key}.recipientName`]="";
          changes[`monthlyRecords.${cycle.key}.recipientMemberId`]="";
          records[cycle.key]={...record,recipientName:"",recipientMemberId:""};
        }
      });
      if(Object.keys(changes).length)await waitForWrite(updateDoc(doc(db,"committees",activeCommittee),changes));
      await waitForWrite(deleteDoc(doc(db,"committees",activeCommittee,"members",member.id)));
      activeData.monthlyRecords=records;
      renderRecipientOrder(getCycles(activeData.startDate,activeData.endDate));
    }catch(err){alert("ممبر حذف نہیں ہو سکا: "+err.message);}
  });
}
async function receivePayment(memberId,cycle) {
  const member=activeMembers.find(m=>m.id===memberId); if(!member)return;
  const old=Number((member.payments||{})[cycle.key]||0), due=Math.max(0,Number(activeData.amount)-old);
  const answer=prompt(`بقایا رقم: Rs. ${money(due)}\nکتنی رقم وصول ہوئی؟ پوری رقم کے لیے ${due} لکھیں۔`,String(due));
  if(answer===null)return;
  const amount=Number(answer);
  if(!Number.isFinite(amount)||amount<=0||amount>due)return alert("درست رقم درج کریں۔ رقم بقایا سے زیادہ نہیں ہو سکتی۔");
  const newPaid=old+amount;
  try {
    await waitForWrite(updateDoc(doc(db,"committees",activeCommittee,"members",memberId),{[`payments.${cycle.key}`]:newPaid}));
  } catch(err){alert("وصولی محفوظ نہیں ہوئی: "+err.message);}
}
function closeCommittee() {
  if(stopMembers){stopMembers();stopMembers=null;}
  $("committee-detail").hidden=true; $("committee-detail").innerHTML="";
  $("committee-home").hidden=false; activeCommittee=null; activeData=null; activeMembers=[];
}
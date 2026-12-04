import { auth, db } from "./firebase-config.js";
import {
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection,
  query,
  orderBy,
  limit,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const loginScreen = document.getElementById("login-screen");
const appScreen = document.getElementById("app-screen");
const loginForm = document.getElementById("login-form");
const loginError = document.getElementById("login-error");
const loginSubmitBtn = document.getElementById("login-submit-btn");
const resetPasswordBtn = document.getElementById("reset-password-btn");
const logoutBtn = document.getElementById("logout-btn");

const menuBtn = document.getElementById("menu-btn");
const closeMenuBtn = document.getElementById("close-menu");
const sidebar = document.getElementById("sidebar");
const sidebarOverlay = document.getElementById("sidebar-overlay");

const todayDateEl = document.getElementById("today-date");
const todayBillEl = document.getElementById("today-bill");
const todayReceivedEl = document.getElementById("today-received");
const todayPendingEl = document.getElementById("today-pending");
const todayAdvanceEl = document.getElementById("today-advance");
const recentListEl = document.getElementById("recent-transactions-list");

function updateTodayDate() {
  const options = { weekday: "long", year: "numeric", month: "long", day: "numeric" };
  if (todayDateEl) todayDateEl.textContent = new Date().toLocaleDateString("ur-PK", options);
}
updateTodayDate();
setInterval(updateTodayDate, 60000);

function getTodayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

let unsubShops = null;
let unsubTxns = null;
let unsubCollections = null;
let dailyRefreshTimer = null;

onAuthStateChanged(auth, (user) => {
  if (user) {
    loginScreen.classList.add("hidden");
    appScreen.classList.remove("hidden");
    loadDashboardData();
    if (window.location.hash === "#open-menu") {
      menuScrollY = 0;
      sidebar.classList.add("open");
      sidebarOverlay.classList.add("show");
      document.body.classList.add("menu-open");
      document.body.style.top = "0px";
    }
  } else {
    loginScreen.classList.remove("hidden");
    appScreen.classList.add("hidden");
    if (unsubShops) unsubShops();
    if (unsubTxns) unsubTxns();
    if (unsubCollections) unsubCollections();
    if (dailyRefreshTimer) clearInterval(dailyRefreshTimer);
  }
});

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value.trim();

  loginError.style.color = "#dc2626";
  loginError.textContent = "";
  loginSubmitBtn.disabled = true;
  loginSubmitBtn.innerHTML = 'تصدیق ہو رہی ہے... <i class="fa-solid fa-spinner fa-spin"></i>';

  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (error) {
    loginError.textContent = "ای میل یا پاسورڈ غلط ہے۔";
  } finally {
    loginSubmitBtn.disabled = false;
    loginSubmitBtn.innerHTML = 'لاگ ان کریں <i class="fa-solid fa-right-to-bracket"></i>';
  }
});

if (resetPasswordBtn) {
  resetPasswordBtn.addEventListener("click", async () => {
    const email = document.getElementById("email").value.trim();
    if (!email) {
      loginError.style.color = "#dc2626";
      loginError.textContent = "پاسورڈ تبدیل کرنے کے لیے پہلے اوپر ای میل لکھیں۔";
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email);
      loginError.style.color = "#15803d";
      loginError.textContent = "پاسورڈ تبدیل کرنے کا لنک آپ کے ای میل پر بھیج دیا گیا ہے!";
    } catch (error) {
      loginError.style.color = "#dc2626";
      loginError.textContent = "ای میل درست نہیں ہے۔";
    }
  });
}

logoutBtn.addEventListener("click", async () => {
  sidebar.classList.remove("open");
  sidebarOverlay.classList.remove("show");
  document.body.classList.remove("menu-open");
  document.body.style.top = "";
  await signOut(auth);
});

let menuScrollY = 0;
menuBtn.addEventListener("click", () => {
  menuScrollY = window.scrollY || document.documentElement.scrollTop || 0;
  document.body.style.top = `-${menuScrollY}px`;
  sidebar.classList.add("open");
  sidebarOverlay.classList.add("show");
  document.body.classList.add("menu-open");
});
function closeSidebar() {
  const wasOpen = document.body.classList.contains("menu-open");
  if (window.location.hash === "#open-menu") {
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }
  sidebar.classList.remove("open");
  sidebarOverlay.classList.remove("show");
  document.body.classList.remove("menu-open");
  if (wasOpen) { document.body.style.top = ""; window.scrollTo(0, menuScrollY); }
}
closeMenuBtn.addEventListener("click", closeSidebar);
sidebarOverlay.addEventListener("click", closeSidebar);

function loadDashboardData() {
  let todayCollections = [];
  let todayTransactions = [];

  const renderDailyTotals = () => {
    const todayStr = getTodayISO();
    let todayBill = 0;
    let todayReceived = 0;
    let todayPending = 0;
    let todayAdvance = 0;

    todayTransactions.forEach((t) => {
      if (t.date !== todayStr) return;
      const bill = Number(t.bill || 0);
      const received = Number(t.received || 0);
      const oldEntryRecovery = Number(t.baqayaWasool || 0);
      todayBill += bill;
      todayReceived += received;
      todayPending += Math.max(0, bill - received - oldEntryRecovery);
      todayAdvance += Math.max(0, received - bill);
    });

    todayCollections.forEach((c) => {
      if (c.date === todayStr) todayReceived += Number(c.amount || 0);
    });

    todayBillEl.textContent = `Rs. ${todayBill.toLocaleString("en-PK")}`;
    todayReceivedEl.textContent = `Rs. ${todayReceived.toLocaleString("en-PK")}`;
    todayPendingEl.textContent = `Rs. ${todayPending.toLocaleString("en-PK")}`;
    todayAdvanceEl.textContent = `Rs. ${todayAdvance.toLocaleString("en-PK")}`;
  };

  if (dailyRefreshTimer) clearInterval(dailyRefreshTimer);
  dailyRefreshTimer = setInterval(renderDailyTotals, 60000); // تاریخ بدلنے پر روزانہ کے ٹوٹل خود صفر ہو جائیں گے

  const txnQuery = query(collection(db, "transactions"), orderBy("timestamp", "desc"));
  unsubTxns = onSnapshot(txnQuery, (snapshot) => {
    todayTransactions = [];
    const recentItems = [];
    snapshot.forEach((d) => {
      const t = d.data();
      todayTransactions.push(t);
      if (recentItems.length < 5) recentItems.push(t);
    });
    renderDailyTotals();

    if (recentItems.length === 0) {
      recentListEl.innerHTML = `<p class="demo-note"><i class="fa-solid fa-receipt"></i> ابھی تک کوئی لین دین درج نہیں ہوا۔</p>`;
      return;
    }
    recentListEl.innerHTML = recentItems.map((item) => {
      const totalRec = Number(item.received || 0) + Number(item.baqayaWasool || 0);
      const bill = Number(item.bill || 0);
      const rem = bill - totalRec;
      return `<div class="txn-card"><div class="txn-info"><h4>${item.shopName || "دکان"}</h4><small><i class="fa-regular fa-calendar"></i> ${item.date || ""} • بل: ${bill} | وصول: ${totalRec}</small></div><div class="txn-amount ${rem > 0 ? 'pending' : 'received'}"><strong>Rs. ${Math.abs(rem).toLocaleString("en-PK")}</strong><span>${rem > 0 ? 'بقایا' : 'کلیئر'}</span></div></div>`;
    }).join("");
  });

  unsubCollections = onSnapshot(collection(db, "shop_collections"), (snapshot) => {
    todayCollections = [];
    snapshot.forEach((d) => todayCollections.push(d.data()));
    renderDailyTotals();
  });
}

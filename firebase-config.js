import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCGr7_A96-XlD8ZxSnz4zaefX2Y3Fjv2Rs",
  authDomain: "waqaskhata-fafc0.firebaseapp.com",
  projectId: "waqaskhata-fafc0",
  storageBucket: "waqaskhata-fafc0.firebasestorage.app",
  messagingSenderId: "614908134652",
  appId: "1:614908134652:web:7a4e2e234c4e2b8b3cc379",
  measurementId: "G-D3H99S1LDG"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
// Persistent IndexedDB cache: previously-read records remain available offline,
// and Firestore queues writes until the connection returns.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager()
  })
});

// Cache the application shell and Firebase SDK for offline reopening.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch((error) => {
      console.warn("Service worker registration failed:", error);
    });
  });
}

// Firestore writes are applied to the local cache immediately. When offline,
// their server acknowledgement can remain pending; don't freeze the form/UI.
export function waitForWrite(writePromise) {
  return Promise.race([
    writePromise,
    new Promise(resolve => setTimeout(() => resolve({ pendingSync: true }), 1200))
  ]);
}

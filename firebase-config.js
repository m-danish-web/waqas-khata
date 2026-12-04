import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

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
export const db = getFirestore(app);

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import {
  getDatabase,
  ref,
  onValue,
  set,
  update,
  remove,
  get,
  runTransaction,
  onDisconnect,
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signInAnonymously,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyAIN3lTpoFW5vgZYSLArQbRPgJsJEv-ZhQ",
  authDomain: "snack-betting-v3.firebaseapp.com",
  databaseURL: "https://snack-betting-v3-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "snack-betting-v3",
  storageBucket: "snack-betting-v3.firebasestorage.app",
  messagingSenderId: "1023774936697",
  appId: "1:1023774936697:web:fd46370b70f102d8550ea8"
};

const app = initializeApp(firebaseConfig);
const db = getDatabase(app);
const auth = getAuth(app);

window._db = db;
window._ref = ref;
window._set = set;
window._update = update;
window._remove = remove;
window._get = get;
window._onValue = onValue;
window._auth = auth;
window._signIn = signInWithEmailAndPassword;
window._signInAnon = signInAnonymously;
window._onAuthStateChanged = onAuthStateChanged;
window._runTransaction = runTransaction;
window._onDisconnect = onDisconnect;
window._firebaseReady = true;
window.dispatchEvent(new Event("firebaseReady"));

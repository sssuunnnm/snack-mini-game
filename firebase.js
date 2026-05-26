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
  query,
  orderByKey,
  limitToLast,
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js";
import {
  getAuth,
  signInWithEmailAndPassword,
  signInAnonymously,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyBKN2nQJTneH3JYRN_ShIFqJbWkG-vdWG0",
  authDomain: "snack-mini-game.firebaseapp.com",
  databaseURL: "https://snack-mini-game-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "snack-mini-game",
  storageBucket: "snack-mini-game.firebasestorage.app",
  messagingSenderId: "658312207012",
  appId: "1:658312207012:web:a6e2be5b2a35e54b842431"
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
window._query = query;
window._orderByKey = orderByKey;
window._limitToLast = limitToLast;
window._firebaseReady = true;
window.dispatchEvent(new Event("firebaseReady"));

// src/lib/firebase.js
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyD1omB34Sl5vOOVpFsaKFvQx00A_y7zjzA",
  authDomain: "oncompare-cfee8.firebaseapp.com",
  projectId: "oncompare-cfee8",
  storageBucket: "oncompare-cfee8.firebasestorage.app",
  messagingSenderId: "943058469818",
  appId: "1:943058469818:web:6e0c5a22b14cc2ce1ed383",
  measurementId: "G-50SHNW6VKV"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
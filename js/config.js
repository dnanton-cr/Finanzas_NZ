// config.js — ajustes generales (Firebase, tipos de cambio, seguridad). Lo usan las dos páginas.

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCHvRHg7Ok1lJmZjnsI56d9giSe9LXfNUo",
  authDomain: "finanzasnz-16d54.firebaseapp.com",
  projectId: "finanzasnz-16d54",
  storageBucket: "finanzasnz-16d54.firebasestorage.app",
  messagingSenderId: "397626969769",
  appId: "1:397626969769:web:335267b0ff4b80f91f23b8",
  measurementId: "G-SN5RCHRYPN"
};
const USD_CRC = 445;          // colones por 1 dólar
const EUR_USD = 1.08;         // dólares por 1 euro
const USAR_FIREBASE = true;   // false = forzar datos locales (demo)

// Dejar SEGURIDAD_ACTIVA = false hasta crear los usuarios, los docs usuarios/{uid}
// y publicar las reglas nuevas. Ver docs/SEGURIDAD.md.
const SEGURIDAD_ACTIVA = true;

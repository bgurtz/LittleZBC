import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'littlezbc.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'littlezbc',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'littlezbc.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '161140844383',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:161140844383:web:a16d95a74ca273e10478ea',
};

const configured = Boolean(firebaseConfig.apiKey && firebaseConfig.apiKey !== 'your_firebase_web_api_key');
export const app = configured ? initializeApp(firebaseConfig) : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;
export const googleProvider = new GoogleAuthProvider();
export const firebaseReady = configured;

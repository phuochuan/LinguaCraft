importScripts("https://www.gstatic.com/firebasejs/12.18.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/12.18.0/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyBBYpu3BKSSXEW9r213Jy3kClfiCS2P1VU",
  authDomain: "funchinese-735a4.firebaseapp.com",
  projectId: "funchinese-735a4",
  storageBucket: "funchinese-735a4.firebasestorage.app",
  messagingSenderId: "62617222895",
  appId: "1:62617222895:web:c253a4084ea25b6452251a",
  measurementId: "G-EBYSV08CLE",
});

const messaging = firebase.messaging();
messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || "LinguaCraft";
  self.registration.showNotification(title, {
    body: payload.notification?.body || "Bạn có thông báo mới.",
    icon: "/linguacraft-mark.svg",
    data: { link: payload.data?.link || "/home/student" },
  });
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow(event.notification.data?.link || "/home/student"));
});

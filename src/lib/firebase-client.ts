import { getApp, getApps, initializeApp } from "firebase/app";
import { getAnalytics, isSupported as isAnalyticsSupported } from "firebase/analytics";
import { getMessaging, getToken, isSupported as isMessagingSupported, onMessage } from "firebase/messaging";

const firebaseConfig = {
  apiKey: "AIzaSyBBYpu3BKSSXEW9r213Jy3kClfiCS2P1VU",
  authDomain: "funchinese-735a4.firebaseapp.com",
  projectId: "funchinese-735a4",
  storageBucket: "funchinese-735a4.firebasestorage.app",
  messagingSenderId: "62617222895",
  appId: "1:62617222895:web:c253a4084ea25b6452251a",
  measurementId: "G-EBYSV08CLE",
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

function isIOSDevice() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isStandaloneWebApp() {
  return window.matchMedia("(display-mode: standalone)").matches
    || Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
}

function reportPushClientError(code: string, message: string) {
  void fetch("/api/student/push-subscriptions/errors", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: code.slice(0, 120), message: message.slice(0, 500) }),
  }).catch(() => undefined);
}

export async function initializeFirebaseAnalytics() {
  if (await isAnalyticsSupported()) getAnalytics(app);
}

export async function subscribeToPushNotifications() {
  if (isIOSDevice() && !isStandaloneWebApp()) {
    const message = "Trên iPhone/iPad, hãy mở menu Chia sẻ của Safari, chọn “Thêm vào Màn hình chính”, rồi mở LinguaCraft từ biểu tượng mới để bật thông báo.";
    reportPushClientError("ios-home-screen-required", message);
    throw new Error(message);
  }
  if (!(await isMessagingSupported())) {
    const message = "Phiên bản trình duyệt này chưa hỗ trợ thông báo web. Hãy cập nhật Safari hoặc dùng Chrome/Edge mới nhất.";
    reportPushClientError("messaging-unsupported-browser", message);
    throw new Error(message);
  }
  const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
  if (!vapidKey) {
    const message = "Hệ thống chưa cấu hình Firebase VAPID key.";
    reportPushClientError("missing-vapid-key", message);
    throw new Error(message);
  }

  if (Notification.permission === "denied") {
    const message = "Thông báo đang bị chặn. Hãy mở cài đặt trang web của trình duyệt và cho phép Thông báo.";
    reportPushClientError("notification-permission-denied", message);
    throw new Error(message);
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    const message = "Bạn chưa cho phép LinguaCraft gửi thông báo.";
    reportPushClientError(`notification-permission-${permission}`, message);
    throw new Error(message);
  }

  await navigator.serviceWorker.register("/firebase-messaging-sw.js", { scope: "/" });
  const registration = await navigator.serviceWorker.ready;
  let token: string;
  try {
    token = await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: registration });
  } catch (tokenError) {
    const code = typeof tokenError === "object" && tokenError && "code" in tokenError
      ? String(tokenError.code).slice(0, 120)
      : "unknown";
    const message = tokenError instanceof Error ? tokenError.message.slice(0, 500) : "Unknown Firebase messaging error";
    reportPushClientError(code, message);
    throw new Error(`Firebase không tạo được token (${code}). ${message}`);
  }
  if (!token) throw new Error("Không thể tạo mã đăng ký thông báo.");

  const response = await fetch("/api/student/push-subscriptions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
  if (!response.ok) throw new Error("Không thể lưu đăng ký thông báo.");
  return token;
}

export async function listenForForegroundMessages(onNotification: (payload: { title: string; body: string }) => void) {
  if (!(await isMessagingSupported())) return () => undefined;
  return onMessage(getMessaging(app), (payload) => {
    onNotification({
      title: payload.notification?.title ?? "LinguaCraft",
      body: payload.notification?.body ?? "Bạn có thông báo mới.",
    });
  });
}

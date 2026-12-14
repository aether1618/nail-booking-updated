/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/13.5.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/13.5.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyDReT5XEOZMiCQ' + 'plnxk4bsTBIjuXsRZd98',
  authDomain: 'aether-f14f1.firebaseapp.com',
  projectId: 'aether-f14f1',
  storageBucket: 'aether-f14f1.firebasestorage.app',
  messagingSenderId: '248256165496',
  appId: '1:248256165496:web:67fb95ebd626edd8001f8d',
  measurementId: 'G-1KHXCCD5HV',
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const notification = payload.notification || {};
  const data = payload.data || {};

  const title = notification.title || data.title || 'Նոր գրանցում';
  const body =
    notification.body ||
    data.body ||
    'Հաճախորդը նոր գրանցում է կատարել Ձեր էջում։';

  self.registration.showNotification(title, {
    body,
    icon: '/icon-192.png',
    tag: data.appointmentId || 'anahit-new-booking',
    renotify: true,
    data: {
      url: data.url || '/#/admin',
    },
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/#/admin';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client && !client.url.includes('admin')) {
            return client.navigate(targetUrl);
          }
          return client;
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});

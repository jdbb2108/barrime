const sections = { lejos: "/mari/lejos", bitacora: "/mari/bitacora", reply: "/mari/bitacora" };

self.addEventListener("push", (event) => {
  let data;
  try { data = event.data?.json(); }
  catch { return; }
  const path = Object.hasOwn(sections, data?.topic) ? sections[data.topic] : null;
  if (!path) return;
  event.waitUntil(self.registration.showNotification("Mari", {
    body: data.body,
    icon: "/mari-push-192.png",
    tag: data.topic,
    renotify: true,
    data: { path },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = event.notification.data?.path;
  if (!Object.values(sections).includes(path)) return;
  const url = new URL(path, self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const existing = windows.find((client) => client.url === url);
    if (existing) return existing.focus();
    return self.clients.openWindow(url);
  })());
});

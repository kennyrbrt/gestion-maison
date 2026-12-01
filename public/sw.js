/* Service worker minimal : nécessaire à l'installation de l'appli. Aucune mise en cache : les données restent toujours à jour. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});

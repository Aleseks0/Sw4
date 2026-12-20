const CACHE = 'smeny-v142';
const ASSETS = [
  '/src/simple-controls.js',
  '/src/request-workflow.js',
  '/src/request-workflow-ui.js',
  '/src/leave-range.js',
  '/src/leave-range-ui.js',
  '/src/calendar-menu.js',
  '/src/signature-pad.js',
  '/src/request-groups.js',
  '/src/annual-overtime.js',
  '/src/calendar-delete.js',
  '/src/auto-cycle.js',
  '/src/planned-requests.js',
  '/',
  '/sw.js',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.png',
  '/src/style.css',
  '/src/document-requests.js',
  '/src/availability-ui.js',
  '/src/planner-tools.js',
  '/src/workflow-ui.js',
  '/src/availability.js',
  '/src/excel.js',
  '/src/confirmation.js',
  '/src/activity.js',
  '/src/income-goal-ui.js',
  '/src/payslip-photo-ui.js',
  '/src/income-goal.js',
  '/src/derived.js',
  '/src/payslip-photo.js',
  '/src/shift-time.js',
  '/src/attachments.js',
  '/src/state-storage.js',
  '/src/confirmation-ui.js',
  '/src/monthly-overtime-ui.js',
  '/src/bulk-edit.js',
  '/src/quick-tools.js',
  '/src/fflate.js',
  '/src/data.js',
  '/src/tariffs.js',
  '/src/schedule-export.js',
  '/src/balancing.js',
  '/src/model.js',
  '/src/backup.js',
  '/src/backup-crypto.js',
  '/src/plausibility.js',
  '/src/checklist-link.js',
  '/src/statistics.js',
  '/src/statistics-ui.js',
  '/src/payslip-diff.js',
  '/src/leave-alerts.js',
  '/src/assistant-ui.js',
  '/src/productivity.js',
  '/src/workflow.js',
  '/src/planner-ui.js',
  '/src/bulk-edit-ui.js',
  '/src/insights.js',
  '/src/rest.js',
  '/src/app.js',
  '/src/planning.js',
  '/src/user-profile-ui.js',
  '/src/activity-ui.js',
  '/src/navigation-ui.js',
  '/src/user-profile.js',
  '/src/data-actions.js',
  '/src/change-history.js',
  '/src/monthly-overtime.js',
  '/src/attachments-ui.js',
  '/src/service-tags.js',
  '/src/periods.js',
  '/src/quick-guide.js',
  '/src/service-tags-ui.js',
  '/src/forms/compensatory.png',
  '/src/forms/vacation.png',
  '/src/forms/recovery.png',
  '/src/forms/swap.png',
  '/src/vendor/ocr/tesseract.min.js',
  '/src/vendor/ocr/worker.min.js',
  '/src/vendor/ocr/tesseract-core-lstm.wasm.js',
  '/src/vendor/ocr/ces.traineddata',
];
const bundledPaths = new Set(ASSETS);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      const previous = keys.filter((key) => /^smeny-v[0-9]+$/.test(key) && key !== CACHE);
      await Promise.all(previous.map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // The document and its imports append a version to local styles and scripts.
  // Use the same cache key on first offline launch and after an online reload.
  const isBundledVersion = bundledPaths.has(url.pathname) && url.search === '?v=1.0.110';
  const key = isBundledVersion ? url.pathname : request;
  event.respondWith(
    (async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then((cache) => cache.put(key, copy)));
        }
        return response;
      } catch {
        const cache = await caches.open(CACHE);
        const cached = await cache.match(key);
        if (cached) return cached;
        if (request.mode === 'navigate') {
          const shell = await cache.match('/index.html');
          if (shell) return shell;
        }
        return Response.error();
      }
    })(),
  );
});

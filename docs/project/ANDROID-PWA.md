# GangNiagaBot on Android

> **Status pengesahan:** manifest dan tiga ikon disahkan pada domain produksi. Pemasangan dan pembukaan standalone pernah disahkan pada binaan preview melalui emulator Android 16, tanpa menguji log masuk. Jangan lapor ujian pemasangan pada domain live atau peranti pengguna sebagai lulus hanya kerana ujian preview lulus. [Panduan pengguna](../handbook/everyday-use.md) · [Status ciri](../handbook/status.md).

GangNiagaBot's installable web app uses the existing site and workspace. No APK, Play Store, or Termux is required.

1. Open the HTTPS GangNiagaBot site in Chrome on Android, not inside another app's embedded browser.
2. Tap **More (⋮) → Add to Home screen → Install** (the menu wording can vary by Chrome version).
3. Open the GN icon from Home Screen. A successful app install opens the usual workspace entry in a standalone window, without Chrome's address bar.

The manifest lives at `/manifest.webmanifest`; its stable ID, scope and start URL all use the same origin. The regular and maskable icons are rasterized from the NIAGA/PIXEL GN mark. The maskable variant keeps the full mark inside the platform safe circle.

This is online-only: the PWA does not add a service worker, offline data storage, push notifications or a new authentication flow. An installed preview belongs to that preview origin; install again from the production domain when released.

For release verification, check that the deployed manifest returns JSON and all three icons return PNG, then install from Chrome on a real Android device and open the launcher icon. Viewing the website in a desktop phone-size viewport alone is not proof of Android installation.

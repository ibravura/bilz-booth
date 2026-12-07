# Bilz Booth — 360 Photo Booth app (v1, first test)

A LumaBooth-style capture/share web app for **Bilz Entertainments** (360 photo booth,
$100/hr, 2-hr minimum, info@bilzentertainments.com, @bilz_entertainments).
Lean first version — simple and easy to use above all. 4 steps, one action per screen,
huge buttons, almost no text.

## What it does (v1)

1. **Event setup** — event name + date, pick an overlay (Bilz medallion, Gold frame, or
   None), pick the clip (15-sec video or 3-sec loop), pick the run mode (Operator or
   Guest self-service).
2. **Capture** — one giant START button → 3-second countdown → records 15 seconds
   (or a 3-second loop) from the device camera at 720p, overlay composited on the
   video → preview with just **Retake / Use it**.
3. **Share** — after a video is kept, the app shows a big QR code plus 4 big buttons:
   **Share** (native Web Share API — AirDrop / Quick Share / Messages / Mail on the
   phone's share sheet), **WhatsApp**, **Email**, **Download**. A confetti burst plays
   when a video is saved.
4. **Gallery** — grid of the night's videos, each with Share / Save / Delete, event
   stats (videos taken, shares, guests), a **Play slideshow** mode (auto-plays the
   night's videos on a TV/second screen, with a Cast button where the browser offers
   AirPlay/Chromecast), and one tap to end the event and clear all videos (with confirm).

Extras that made v1 (all behind the "Modes"/setup choices, not in the main path):
- **Guest self-service mode** — unattended "Tap to start" attract screen so guests
  record themselves.
- **GIF / Boomerang mode** — 3-second looping clip alongside the 15-second video.
- **Branded end-card** — every 15-sec video ends with a Bilz card (logo, "Book Bilz
  for your next event", bilzentertainments.com, @bilz_entertainments).
- **Event stats** — videos taken and shares, per event, on the gallery screen.

## Files

| File | What it is |
|---|---|
| `index.html` | The whole app (single page, no external scripts, no CDN) |
| `qr.js` | Dependency-free QR encoder (byte mode, EC level M, versions 1–4, mask 0), verified decodable by OpenCV on 5 test strings |
| `manifest.json` | PWA manifest (standalone, portrait) |
| `sw.js` | Offline-first service worker (app shell cached on first load) |
| `logo.png` | Bilz logo (copied from bilz-logo-transparent.png) |
| `overlay-bilz.png` | Default overlay, 720×1280 transparent (green medallion, gold ring, white fan + "Bilz") |
| `overlay-gold.png` | Gold-frame overlay, 720×1280 transparent |
| `qr-book.png` | QR linking to bilzentertainments.com ("Book Bilz") |
| `icon-192.png`, `icon-512.png` | PWA icons (navy, green fan, white "Bilz") |

## How the QR / sharing really works (v1 — read this)

Videos are stored **on-device in IndexedDB** and the app works fully offline after
first load (venues have bad wifi). That means a QR "video link" of the form
`https://<pages-url>/bilz-booth/?v=<id>` only resolves on the booth device itself.
On a guest's phone the app shows a clear message: *"This video lives on the booth
iPad — ask the operator to send it to you by AirDrop or WhatsApp."*

The **real v1 delivery is the native Share button** (the actual video file, via
AirDrop / Quick Share / Messages / WhatsApp / Mail) plus the Download button.
WhatsApp and Email buttons share the video link + a short Bilz message; if the
phone can share a file directly to WhatsApp, the file is shared instead.

**V2 (not built):** a hosted gallery — videos uploaded to a small backend (Cloudflare
Worker, same pattern as the BAMLAT photo-upload Worker) so the QR link downloads
the video from anywhere. That is the only way QR scan-to-download works
cross-device.

## Deploy (GitHub Pages, via browser — same as Little Learners)

1. Create a new public repo on GitHub, e.g. `bilz-booth`.
2. Upload all files in this folder (index.html, manifest.json, sw.js, qr.js,
   logo.png, overlay-bilz.png, overlay-gold.png, qr-book.png, icon-192.png,
   icon-512.png) to the repo root.
3. Settings → Pages → deploy from `main` branch, root folder.
4. Open `https://ibravura.github.io/bilz-booth/` on the iPad, then "Add to Home
   Screen" for the standalone app feel. Load once on wifi; after that it works
   offline at the venue.

## Real-device test (Billy — iPad)

1. Open the Pages URL, Add to Home Screen, open the app.
2. Start an event, allow the camera, tap START — check the 3-second countdown,
   the 15-second recording, the overlay on the preview, and Retake / Use it.
3. On the share screen: tap **Share** and AirDrop the video to your phone.
   Check the QR scans and shows the guest screen on the booth iPad.
4. Try Guest self-service mode (attract screen, "Tap to start").
5. Gallery → Play slideshow on a second screen if you have one.
6. Test offline: load once, switch the iPad to airplane mode, reload — the app
   and saved videos should still work.

## Honest limits

- **Cannot drive the 360 spinner arm hardware.** The arm still runs on its own
  controller; the app only records from the device camera.
- **No true native slow-mo in a browser.** The arm's speed does the slow-mo work;
  the app records at normal speed (video is saved at 8 Mbps).
- **iOS Safari camera/MediaRecorder limits:** Safari prefers MP4 (H.264) when
  available and falls back to WebM; `navigator.share` with files works on iOS 15+
  and Android; the end-card is baked into the video only while the app draws the
  camera feed through the canvas (the normal path) — if canvas capture is
  unavailable the app falls back to the raw camera stream and the overlay/end-card
  are preview-only.
- **No accounts, no server, no uploads in v1.** Everything is on-device.
  Test-mode data does not sync between devices.
- Overlay PNGs are 720×1280 masters for the app; 1080×1920 versions are the
  print masters in `~/workspace/bilz-entertainments/` and are not used here.

## Parked for later (do NOT build yet)

- AI highlight reel of the night
- Background removal
- Filters / effects
- Hosted gallery for true QR scan-to-download (see "How the QR really works")

## Native packaging later (if wanted)

The app is Capacitor-ready (single page, no build step): `npm i @capacitor/core
@capacitor/cli`, `npx cap init "Bilz Booth" com.bilzentertainments.booth`,
`npx cap add ios` / `npx cap add android`, copy this folder into `www/`,
`npx cap sync`, then open in Xcode / Android Studio. Camera and share
permissions are the only native bits needed; the web code already uses
`getUserMedia` and the Web Share API.

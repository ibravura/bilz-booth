# Bilz Booth — 360 Photo Booth app (v1.5)

A LumaBooth-style capture/share web app for **Bilz Entertainments** (360 photo
booth, $100/hr, 2-hr minimum, info@bilzentertainments.com,
@bilz_entertainments). v1.5 is the **simpler** version: Admin
sets up events in advance with just name, date, overlay and length, guests just tap Start, every job gets a shareable
customer gallery, and every video is backed up to Cloudflare R2. Custom overlays and music upload right in the event form, and the Saved screen has a big Next guest button so the event keeps flowing. Slow-mo is now a LumaBooth-style **speed ramp** (normal → fast → slow → fast → normal). Two buttons were removed in v1.5: the duplicate End event link on the capture screen (End event lives in the Gallery) and the separate Admin Lock button (← Home now locks Admin).

## The flow

1. **Home** — your events/jobs. Tap **▶ Start event** on the one you are going
   for. The home screen shows Local mode vs Backup on, and how many videos are
   still waiting to upload.
2. **Admin (PIN 1234, changeable)** — set up events in advance: event name,
   date, customer, **overlay (1 of 3 built-ins, or your uploaded design)**,
   **video length (15 / 25 / 30 sec)**, **slow-mo on/off**, **song** (built-in
   loop, your saved track, or upload your own). **Overlays tab** — upload
   transparent PNGs designed elsewhere (720×1280). **Music tab** — upload MP3s
   (~30 sec) and preview them. Saved events list. Jobs & Backup: gallery
   links, regenerate links, delete jobs, sync status, export. Settings: Worker
   connection, change PIN.
3. **Capture (locked)** — guests see only the event name and a giant START
   button. Countdown → records at 720p for the chosen length → overlay + event
   name baked in, music mixed in, slow-mo made automatically if the event has
   it on. **No settings for guests to change** — that is the point: it saves
   time and energy at events. Front/back camera switch (🔄) and mirror (🪞)
   sit on the video itself.
4. **Preview** — just **Retake / Use it**. (Slow-mo is an Admin setting now,
   not a guest choice.)
5. **Share** — big QR for the **event gallery link** + 4 big buttons: **Share**
   (native Web Share API — AirDrop / Quick Share / Messages / Mail),
   **WhatsApp**, **Email**, **Download**. Confetti when a video is saved.
6. **Gallery (operator)** — grid of the night's videos with Share / Save /
   Delete, stats (videos, shares, backed up), **Copy gallery link**,
   **Play slideshow** (auto-plays the night's videos on a TV/second screen,
   with a Cast button where the browser offers AirPlay/Chromecast), **End event**
   (marks the job done — videos stay saved in the job, nothing is deleted).
7. **Customer gallery** — the link Billy sends the customer afterwards. Clean,
   professional page: Bilz header, event name + date, video grid, download
   buttons. Works from anywhere once the backup Worker is set up.

## Overlays — exactly 3, flowers, transparent, lively

- **Bloom 🌸** — green medallion + Bilz logo top, flowers in the corners, navy
  band with the event name.
- **Garden 🌼** — gold frame, flower garland along the bottom, logo pill top,
  event name in serif.
- **Tropical 🌺** — bright gradient border, big hibiscus flowers, glowing
  event name.

All 3 are drawn live on canvas at capture time, so the typed event name
appears in the video automatically, and every one carries the Bilz logo. The
middle of the frame is always clear video — flowers and bands sit only on the
edges, so the overlay is transparent where it matters.

## Custom overlays — upload your own PNG (v1.4)

- **Admin → Overlays → Upload overlay**: pick a transparent PNG you designed
  elsewhere (Canva, Photoshop…). **Recommended size 720×1280 (9:16)** — the
  live canvas size. A different size is accepted with a warning and stretched
  to fit the 720×1280 stage.
- Name it, preview it on the mini stage, and it appears in the event form's
  Overlay picker next to Bloom/Garden/Tropical. Pick it per event — it is
  drawn onto the recorded video (baked into the file) exactly as designed.
- **The event name is NOT added on top of a custom overlay** — include it in
  your design if you want it in the video (the built-ins add it themselves).
- Stored in IndexedDB on this device. Files over ~5 MB get a warning.
- Deleting an overlay switches any events using it back to Bloom.

## Music — Admin only

Guests never see a music option. The song is chosen per event in Admin:
**None / Party / Afro / Chill** built-in loops (simple Web Audio patterns,
rendered in the browser, no audio files, works offline) or **upload your own
audio file** (mp3 etc., decoded in the browser and looped). The music is mixed
with the microphone into the recorded video.

- **There is no song library in the app.** It cannot bundle or fetch
  copyrighted songs — no Spotify/Apple Music tracks. The app says this plainly
  in Admin: "Upload your own song or use a built-in loop."

## Custom music — your MP3 library (v1.4)

- **Admin → Music → Upload music**: pick an MP3 (about 30 seconds is ideal —
  clip lengths are 15 / 25 / 30 sec). It shows the duration, and you can
  preview-play it right there in Admin.
- Saved tracks appear in the event form's Music picker next to None / Party /
  Afro / Chill. Pick one per event — it is mixed into the recorded video's
  audio through the same path as the built-in loops.
- A track longer than the clip plays from the start; a shorter one loops.
  Files over ~10 MB get a warning.
- Stored in IndexedDB on this device. Deleting a track switches any events
  using it back to no music.
- The old one-off "Upload" button in the event form still works (loads a song
  for that event only, not saved); use Admin → Music to keep a track.

## Slow-mo — Admin setting, per event (speed ramp, v1.5)

If slow-mo is on for the event, the saved video is the **speed-ramp**
version, made automatically after recording by re-recording the clip through
a canvas: normal speed first, then a little fast, then slow in the middle,
then fast, then back to normal. Segments (of the clip): 0–15% at 1.0x,
15–30% at 1.5x, 30–62% at 0.4x, 62–78% at 1.5x, 78–100% at 1.0x.
Output runs ~1.4x the clip length (a 15-sec clip becomes ~21 sec).

- **The slow-mo version is video-only (no sound).**
- **Browsers cannot record true 120fps slow-mo** like a native camera app.
  This slow-mo is made from the normal recording, so it is smooth but not as
  smooth as native high-frame-rate slow-mo.
- Making one takes a little longer than the clip (a 30-sec video takes ~40 sec).
- Some browsers clamp very slow playback rates (0.4x → 0.5x); the ramp shape
  still holds, just slightly less slow in the middle.

## Jobs, gallery links & backup

- Every event is a **job** with its own gallery page and a shareable link:
  `https://ibravura.github.io/bilz-booth/?g=<token>`.
- Gallery links use **unguessable random tokens** (20 characters). Regenerate
  the token any time in Jobs & Backup — the old link stops working.
- **Backup (Cloudflare Worker + R2)** — `worker.js` in this repo. When the
  Worker URL is saved in Admin → Settings, every finished video uploads
  automatically when the iPad is online; offline videos are queued and sent
  later (retry on reconnect, on opening Jobs & Backup, or with **Sync now**).
  Exact setup steps: **`SETUP.md`** (about 15 minutes, free plan).
- **Until the Worker is deployed, the app runs in clearly-labelled local mode:**
  videos stay on-device in IndexedDB, the gallery works on the booth device,
  and Admin → Jobs & Backup offers **Export all jobs (.json)** (event + video
  metadata) plus **⬇ All** per job (downloads every video file).
- **Delete** in Jobs & Backup removes the event and all its videos — on the
  device **and** in the R2 backup — with a confirm. There is no undo.

## Security & data protection

- **Admin is PIN-gated** (default **1234**, changeable in Admin → Settings).
  The PIN is stored as a salted SHA-256 hash — never as plaintext.
- **Guest mode cannot see settings, other events, or other events' videos.**
  The capture/share screens show only the active event.
- **Gallery links are token-based and revocable** (regenerate the token).
- **No guest personal data is collected** — no names or emails are stored
  unless a guest types them into a share sheet themselves.
- **HTTPS only** (GitHub Pages enforces it); **no secrets in the app code** —
  the Worker holds the `ADMIN_KEY` as a secret, and the app keeps the Worker
  URL + admin key only on the booth device (Admin → Settings).
- Videos are served only through the Worker (`/v/<token>/<file>`); the R2
  bucket itself is not public. Uploads are accepted only for event tokens
  that exist.

## Layout — fits on one screen

The guest flow (Home → Capture → Preview → Share) fits an iPad screen
(1024×768 and 1180×820) with **no scrolling** to reach the Start button:
100dvh layout, compact hero/steps/card, and a stage that sizes itself to the
free space. Short-screen rules shrink things further below 780px and 660px
height. Admin panels and galleries scroll internally — that is fine, they are
not the guest flow.

## Files

| File | What it is |
|---|---|
| `index.html` | The whole app (single page, no external scripts, no CDN) |
| `qr.js` | Dependency-free QR encoder (byte mode, EC level M), verified decodable by OpenCV |
| `worker.js` | Cloudflare Worker — backup uploads, hosted galleries, job listing (needs R2 + secrets, see SETUP.md) |
| `SETUP.md` | Exact Worker + R2 setup steps |
| `manifest.json` | PWA manifest (standalone, portrait) |
| `sw.js` | Offline-first service worker (app shell cached on first load) |
| `logo.png` | Bilz logo |
| `overlay-bilz.png`, `overlay-gold.png` | v1 overlay masters — no longer used (v1.2 draws 3 floral overlays live on canvas); kept as design reference |
| `qr-book.png` | QR linking to bilzentertainments.com ("Book Bilz") |
| `icon-192.png`, `icon-512.png` | PWA icons (navy, green fan, white "Bilz") |

## Deploy (GitHub Pages, via browser — same as before)

1. Repo `ibravura/bilz-booth` already exists.
2. Upload the changed files (`index.html`, `sw.js`, `README.md`) plus the new
   files (`worker.js`, `SETUP.md`) to the repo root — same names replace the
   old versions.
3. Pages is already on (main branch, root). Open
   `https://ibravura.github.io/bilz-booth/` on the iPad, then "Add to Home
   Screen". Load once on wifi; after that it works offline at the venue.
4. Set up the backup Worker (SETUP.md) and paste the URL + admin key in
   Admin → Settings.

## Real-device test (Billy — iPad)

1. Open the Pages URL, Add to Home Screen, open the app.
2. **Home** shows "No events yet" → tap **Admin**, PIN **1234** → create an
   event (name, date, customer, pick one of the 3 floral overlays, 25 sec,
   slow-mo on, Afro loop) → **Save event**.
3. Back on Home, tap **▶ Start event** — check the capture screen shows the
   locked settings and nothing to change.
4. Tap START, record — check the overlay **and the event name** are baked into
   the preview, the video is slow-mo, and the Afro loop is in the saved video.
5. On the share screen, scan the QR on your phone — in local mode it says the
   gallery lives on the booth iPad (expected until the Worker is set up).
   AirDrop the video to your phone from **Share**.
6. Gallery → **Copy gallery link**, send it to yourself, open it on your phone.
7. Admin → **Jobs & Backup** → tap **↻ New link** and confirm the old link
   stops working. Try **Delete** on a test event (only a test one!).
8. Change the PIN in Admin → Settings, lock Admin, and check the old PIN no
   longer opens it.
9. Test offline: load once, switch the iPad to airplane mode, reload — the app
   and saved videos should still work.
10. After the Worker is set up (SETUP.md): record a video, check Jobs &
    Backup shows it backed up, and open the gallery link on your phone — the
    videos should play and download from anywhere.
11. **Custom overlay test:** Admin → Overlays → upload a transparent PNG
    (720×1280) → preview it on the mini stage → create an event with it →
    record a clip and check the design is baked into the saved video.
12. **Custom music test:** Admin → Music → upload an MP3 (~30 sec) → tap ▶
    to hear it → create an event with it → record a clip and check the track
    is in the saved video (with sound on).

## Honest limits

- **Cannot drive the 360 spinner arm hardware.** The arm still runs on its own
  controller; the app only records from the device camera. (Separate research
  in `~/workspace/bilz-entertainments/spinner-control-research.md`: try the free
  ChackTok app first; otherwise an ESP32 WiFi box, ~$40–60 in parts.)
- **No true native slow-mo in a browser.** Slow-mo is made from the normal
  recording (video-only, no sound).
- **iOS Safari camera/MediaRecorder limits:** Safari prefers MP4 (H.264) when
  available and falls back to WebM; `navigator.share` with files works on iOS
  15+ and Android; the overlay/end-card are baked into the video only while
  the app draws the camera feed through the canvas — if canvas capture is
  unavailable the app falls back to the raw camera stream and the overlay is
  preview-only.
- **Videos are on-device until the Worker backend is deployed.** The hosted
  gallery and automatic backup need Billy to follow SETUP.md.
- **Custom overlays and custom music are stored on this device only** — the
  backup Worker has no upload path for them, so they do not copy to R2 even
  when backup is on. The app says this plainly in Admin ("stored on this
  device only until backup is on"). If Billy uses a second booth device, the
  overlays/tracks must be uploaded on that device too.
- Overlay PNGs are 720×1280 masters for the app; 1080×1920 versions are the
  print masters in `~/workspace/bilz-entertainments/` and are not used here.

## Parked for later (do NOT build yet)

- AI highlight reel of the night
- Background removal
- Filters / effects
- Native App Store packaging (Capacitor steps: `npm i @capacitor/core
  @capacitor/cli`, `npx cap init "Bilz Booth" com.bilzentertainments.booth`,
  `npx cap add ios` / `npx cap add android`, copy this folder into `www/`,
  `npx cap sync`, then open in Xcode / Android Studio)

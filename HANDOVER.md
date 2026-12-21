# Bilz Booth — Handover (draft, Dec 20, 2026)

Status: draft prepared after the Dec 20 token reset. Not deployed.
Live app at time of writing: **v2.81** at https://app.bilzentertainments.com
Service worker cache in local files: `bilz-booth-v93`.
Local source: `workspace/goals/bilz-360-booth-app-lumabooth-style/files/bilz-booth/`
(`index.html`, `sw.js`, `worker.js`, `README.md`, `SETUP.md`, `logo.png`)

## 1. What it is

1. In-house 360 + photo booth web app for Bilz Entertainments. No LumaBooth fee.
2. Runs independently of Muse: GitHub Pages (app) + Cloudflare Worker/R2 (backup, guest links).
3. Modes at create: 360 / Photo / Both. No customer-name field.
4. PIN gate for Admin. Guest mode has no settings to change.

## 2. Capture and sharing — settled rules, do not change casually

1. Video/overlay size 720x1280. Photo landscape 1800x1200 (3 poses + title panel); strip/grid 4 poses.
2. Recording: balanced 5 Mbps video + 128k audio. Speed first — 8 Mbps was rejected as too big/slow for business.
3. Music from second 0, song only, mic never recorded. No MP3 = silent. Slow-mo is video-only, no sound.
4. Custom overlay: transparent PNG 720x1280. Lettering at the bottom, middle clear for faces, small translucent circled Bilz medallion top-right. Always label preview (viewing only) vs transparent upload file.
5. Photo designs: Bilz Classic, Ivory Gold, Emerald, Midnight, Blush Floral, Aurora Night, Party Confetti, My template (custom upload). Friends Mas Red is NOT in the app (built briefly v2.77, reverted v2.78 at Billy's order).
6. Sharing: one screen, no scroll — Saved!, preview, big QR, vertical circle icons incl. email, Next guest full-width. No Book Bilz row, no sound badge, no auto-return timer.
7. Guest QR page: Save to Photos + Follow @bilz_entertainments on one screen, no scroll. Instagram cannot auto-follow from a link; the button is the closest option.
8. Colourful theme, clean layouts. Plain navy/gold was rejected as too boring. Buttons justified, not too big, nice fonts, no unnecessary lines/borders. Only clean green B mark on PIN/top bars.
9. Page lock: no sideways pan, pinch or double-tap zoom; vertical scroll only. Same rule for Bookings Calendar.

## 3. Backup, sync, offline

1. Worker `bilz-booth-backup`, R2 bucket `bilz-booth-videos`, binding `BILZ_R2`.
2. Secrets live in Cloudflare only (`ADMIN_KEY`, `ALLOWED_ORIGIN`) — never in code, chat, or this file. Admin key entered once per device.
3. With backup + internet, videos auto-sync; **Sync pending 0 = guest links work**.
4. Offline: app records and shows QR locally, but guests cannot open the link until upload. Venue WiFi/hotspot matters. Same link works once synced.
5. Guest links have no delete. Deleting an event (online) deletes cloud videos and kills its guest links.
6. Full sync across devices: creates/edits/deletions should match after refresh/Sync now. Confirm on both phones after any sync change — do not claim proven from one device.
7. Devices: two iPhones + older iPad. Second iPhone has no data of its own (venue WiFi/hotspot; AirDrop works offline). Confirm primary device per event.

## 4. Deploy process

1. Edit local files only. Bump version in Admin → About and cache name in `sw.js` together.
2. Upload changed files to GitHub repo `ibravura/bilz-booth` (web upload; no gh login in VM). GitHub Pages serves app.bilzentertainments.com; DNS managed by Praise — do not ask for his login.
3. Wait for Pages, then close/reopen or refresh on the phone (old cached shell can hide a fix).
4. Never change `bilz-booth-backup` Worker for enquiry-form work — that bridge is separate.

## 5. Agile / modular rule (Billy, Dec 19, 2026)

1. Each function its own separate call. Changes in one section must not break others.
2. Optional decor/preview code guarded so it can never block core buttons. (Cause of the Dec 19 dead Set up button: a photo-decor call leaked into video preview.)
3. Before saying live, regression-test core paths: Set up new event, View events, Admin, gallery, guest Save.
4. Never claim fixed/proven until Billy retests on the actual device/guest phone.

## 6. Known untested / open

1. Billy's test video after v2.81 — sharpness not yet proven.
2. Guest Save to Photos + Follow on a real guest phone.
3. Landscape template end-to-end, non-classic strip/print, create/edit per mode.
4. iPad capture, recording-finish, pinch lock retests.
5. Both-phones-match after a deletion.
6. Public GitHub repo: code readable/copyable, no secrets/data in it. Private repo + Cloudflare Pages recommended; awaiting Billy's pick — do not move hosting until he chooses. Private hosting required before selling the app.

## 7. Selling note

Quote on request only. No price decided, no sale made. Never share Billy's admin key or backup bucket with a buyer; each buyer gets their own hosting/backup.

# Bilz Booth — 360 + Photo Booth app (v2.94)

In-house capture/share web app for **Bilz Entertainments**
(info@bilzentertainments.com, @bilz_entertainments).
Live: https://app.bilzentertainments.com

Admin sets up events in advance, guests just tap Start. Every job gets a
shareable gallery and QR guest links, backed up to Cloudflare R2.

## Flow

1. **Home** — View events / Set up a new event. Sync status shown.
2. **Create (mode first)** — 360 / Photo / Both, name, design, animation, video/music. No customer-name field.
3. **Capture (locked)** — countdown, record, overlay + music baked in. Guests cannot change settings.
4. **Saved / Share** — one screen (Glass, mockup 1): Saved!, bigger flex preview, smaller glass QR card (Scan to save or follow), WhatsApp/Email/Text/Download (+Print for photos) icons visible in one justified row — no Share pill/popover — Next guest › full width at the bottom.
5. **Guest QR page** — single-video scan autoplays instantly (muted, tap for sound), Save to Photos + Follow below.
6. **Gallery** — thumbnails, tap-to-play; viewer: bigger preview, Previous/counter/Next, Close, small round share icons on the sides (WhatsApp/Email/Text left, Download/Copy right) with a bigger glass QR card centred between them — no Share pill/popover — one page (share/QR follow the item), reshare, Copy link, Slideshow, End event.

## Photo booth

1. Layouts: strip and 2x2 grid (4 poses), Landscape 1800x1200 (3 poses + title panel), print-ready.
2. Designs: Bilz Classic, Ivory Gold, Emerald, Midnight, Blush Floral, Aurora Night, Party Confetti, My template (custom upload).

## Overlays and music

1. Custom overlay: transparent PNG 720x1280, lettering at bottom, middle clear, small translucent Bilz medallion top-right.
2. Music Admin-only, from second 0, song only. No MP3 = silent.

## Backup and sync

1. Cloudflare Worker + R2 (see SETUP.md). Sync pending 0 = guest links work.
2. Creates/edits/deletions sync across devices after refresh/Sync now.
3. Offline it records and shows QR, but guest links open only after upload.
4. Viewer side icons + bigger QR (v2.94): share icons small round buttons on the sides (WhatsApp/Email/Text left, Download/Copy right), bigger glass QR card centred between them, preview keeps/gains height, one page justified; handlers unchanged.
5. Viewer redesign (v2.93): preview bigger, WhatsApp/Email/Text/Download/Copy icons visible justified row (no Share pill/popover), Previous/counter/Next + Close, smaller glass QR card, one page justified; handlers unchanged.
6. Saved preview bigger (v2.92): preview flexes larger, QR card smaller, icons 60px, Next guest 50px, one page justified.
7. Saved Glass icons (v2.91): big preview, glass QR card, share icons visible justified row, no Share pill/popover on Saved, Next guest › full width, one page.
8. Saved clean layout (v2.90): Share pill top-right header, preview flexes bigger on top, QR big centred, Next guest › full width at bottom (no overlap), popover labels unclipped, one page.
9. Mockup-2 clean screens (v2.89): recording has no mode pill / event / network / lock-note clutter (Exit + Gallery only); guest single-video QR autoplays instantly muted, Save prefetch waits for playback, Worker serves Range/206 + immutable cache (redeploy worker.js).
10. Viewer (v2.87): fits one page, no scroll — dvh-budget video/buttons/text/icons/QR, QR + caption + safe bottom fully visible, smaller Close; prev/next/share/download/QR unchanged.
11. Gallery (v2.86): 3 compact columns, smaller stats/thumbs/play/check/time, tight Video/Backed-up row, smaller Share/Save/delete and Copy link/Slideshow/End event bar; more videos visible, justified, no overflow/zoom.
12. Home cards (v2.85): status pills Backup on / All backed up / Network fit in full, no truncation; event cards show Start event + Edit only (gallery link stays in Gallery/Jobs), less space, justified, no overflow/zoom.
13. Smaller/slicker UI (v2.84): compact top pills, Admin tabs, Create/Created, About, home Backup/Network row, gallery cards, viewer Previous/Next/icons, Tap to Start and bottom date/network area; justified, no overflow/zoom.
14. Low network (v2.83): uploads queue in background, just-recorded guest first, one at a time, stop on network failure with 15s-120s backoff, auto-resume online/foreground; small requests time out instead of hanging. Recording/gallery/viewer/AirDrop are local. Bitrate unchanged: balanced 5 Mbps + 128k.

## Rules for changes

1. Agile/modular: each function its own call; one section must not break another.
2. Test Set up, View events, Admin, gallery and guest Save before calling a build live.
3. Full detail: HANDOVER.md.

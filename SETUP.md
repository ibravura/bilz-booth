# Bilz Booth — Backup setup (Cloudflare Worker + R2)

The app works in **local mode** without this — videos stay on the booth iPad and
the gallery only opens on that device. Set up the Worker once and you get:

- **Automatic backup** — every video is also saved in your Cloudflare R2 bucket.
- **Customer galleries that work anywhere** — send the gallery link after the
  event and guests can view/download their videos from any phone.
- **A backup of all jobs** — Admin → Jobs & Backup shows what is uploaded and
  what is still waiting.

No account or bucket is created for you here — these are your steps, about
15 minutes, all free on Cloudflare's free plan.

## 1. Create the R2 bucket

1. Go to [dash.cloudflare.com](https://dash.cloudflare.com) and sign in with the
   same account as the BAMLAT worker (`ibrahimbiliamin02@yahoo.com`).
2. Left menu → **R2 Object Storage** → **Create bucket**.
3. Bucket name: `bilz-booth-videos` → **Create bucket**.
4. Done — nothing else to set on the bucket. (R2 egress is free, so guests
   downloading videos costs nothing extra.)

## 2. Create the Worker

1. Left menu → **Workers & Pages** → **Create** → **Create Worker**.
2. Name it `bilz-booth-backup` → **Deploy**.
3. Click **Edit code**, delete the starter code, paste the whole contents of
   `worker.js` from this repo, then **Deploy**.

## 3. Bind the bucket + set the secrets

1. On the Worker page → **Settings** → **Variables**.
2. **R2 Bucket Bindings** → **Add binding**:
   - Variable name: `BILZ_R2`
   - R2 bucket: `bilz-booth-videos`
   - **Save**.
3. **Secrets** (encrypted — never put these in the app code):
   - **Add secret** → name `ADMIN_KEY`, value: a long random string you make up
     (e.g. run `openssl rand -hex 32` in a terminal, or any password generator —
     32+ characters). Keep a copy somewhere safe; the app needs it once.
   - **Add secret** → name `ALLOWED_ORIGIN`, value `https://ibravura.github.io`
4. **Deploy** again (top right) so the bindings and secrets take effect.

## 4. Test it

Open in your browser (replace `<name>` with your Cloudflare account name):

`https://bilz-booth-backup.<name>.workers.dev/api/health`

You should see: `{"ok":true}`

## 5. Connect the app

1. Open the Bilz Booth app → **Admin** (PIN 1234) → **Settings**.
2. **Worker URL**: paste `https://bilz-booth-backup.<name>.workers.dev`
3. **Admin key**: paste the `ADMIN_KEY` value from step 3.
4. **Save connection**.
5. Go to **Jobs & Backup** → **Sync now**. The badge on the home screen should
   change from "Local mode" to "Backup on".

From then on, every video uploads automatically when the iPad is online.
Anything recorded offline is queued and sent later — check Jobs & Backup for
the pending count.

## What it costs

Cloudflare free plan: R2 gives 10 GB storage, 1 million writes and 10 million
reads a month, with **free egress**. A 30-second booth video is ~30 MB, so
10 GB holds roughly 300 videos. If you ever outgrow it, Cloudflare charges
about $0.015/GB/month for extra storage — nothing to do now.

> **Note (v1.3):** custom overlays (Admin → Overlays) and custom music
> (Admin → Music) are stored on the booth device only — this backup does not
> copy them to R2. If you use a second booth device, upload the overlays and
> tracks on that device too.

## If something goes wrong

- `/api/health` does not return `{"ok":true}` → the Worker did not deploy, or
  the URL is wrong. Check Workers & Pages → your Worker → the URL shown there.
- Uploads fail but health is fine → check **Settings → Variables**: the
  `BILZ_R2` binding must point at `bilz-booth-videos`, and `ADMIN_KEY` must
  match exactly what you pasted in the app.
- Gallery link shows "not available" → the event was never published to the
  Worker (it was created before the connection was saved). Open the event in
  Admin and tap **Save event** again — that re-publishes it.
- Old gallery links stop working after you tap **↻ New link** in Jobs & Backup
  — that is the point: the old token is revoked. Send the customer the new link.

## Security notes

- The Worker only accepts uploads for event tokens that exist in R2, and
  admin actions (publish/delete/list jobs) need the `ADMIN_KEY`.
- Gallery links are unguessable random tokens — nobody can guess another
  event's gallery. Regenerate the token any time to revoke a link.
- Videos are served only through the Worker (`/v/<token>/<file>`); the R2
  bucket itself is not public.
- The `ADMIN_KEY` lives only in Cloudflare (secret) and on the booth iPad
  (Admin → Settings). Never share it, never put it in the app code.

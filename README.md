# Mawqi3i (موقعي)

One-screen landing page (English `/`, Arabic `/ar`) with a short request form, automatic first-draft generator, private previews and a small admin.
Node 24+. Running locally needs no packages; Netlify uses one (`@netlify/blobs`).

```bash
node server.js
```

Settings are listed in `.env.example` (load them with `node --env-file=.env server.js`). Tests: `npm test`.

## CRM (`/admin`)
On first run, open `/admin`, enter the setup code printed in the terminal and create your super admin.

- **Dashboard:** new leads, activation requests, active clients, estimated monthly revenue, sources, follow-ups due.
- **Leads:** search, filters, manual entry, CSV export.
- **Pipeline:** drag cards between stages.
- **Lead page:** WhatsApp the preview, status, owner, follow-up date, notes and history, website text.
- **Team:** super admins add agents, disable access and reset passwords. Agents cannot delete, export or manage the team.

- **Payments:** record what each client paid; the CRM works out who is due or overdue.
- **Safety:** deleted leads go to a trash, two people cannot overwrite each other's changes, and repeat submissions stay one lead.
- **Backups:** made daily into `data/backups` (last 30 kept) and downloadable by a super admin. To restore, stop the server, replace `data/mawqi3i.db` with a backup and delete `mawqi3i.db-wal` and `mawqi3i.db-shm`.

Share links with `?utm_source=instagram` (or `?ref=name`) to see where leads come from.

## Daily flow
1. A business submits the form. A draft website exists immediately at `/p/<private token>`.
2. Open the lead, check the preview, press **Send preview on WhatsApp**, set *Preview sent*.
3. The customer presses **Activate my website** or **Request changes**.
4. Collect payment, record it on the lead, then set *Active client*. The site is served at `/s/<name>`.
5. On cancellation set *Cancelled*; preview and site go offline.

## Not built yet
Card payments and automatic billing, automatic WhatsApp sending (use `NOTIFY_WEBHOOK_URL`), custom domains,
photo uploads and Instagram import, automatic translation.

## Hosting
See [NETLIFY.md](NETLIFY.md).

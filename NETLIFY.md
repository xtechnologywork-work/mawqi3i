# Deploy to Netlify

Run these in the project folder, one by one.

```bash
npm install
```
```bash
npx netlify-cli login
```
```bash
npx netlify-cli sites:create
```
```bash
npx netlify-cli link
```
Choose your own setup code (long and hard to guess). It creates the first super admin.
```bash
npx netlify-cli env:set SETUP_CODE "write-your-own-long-code"
```
Your WhatsApp number with country code, digits only:
```bash
npx netlify-cli env:set MAWQI3I_WHATSAPP "974XXXXXXXX"
```
```bash
npx netlify-cli deploy --build --prod
```

Then open `https://YOUR-SITE.netlify.app/admin` straight away and create your super admin.

Optional: Meta (Facebook) Pixel for your ads. Put your Pixel ID in `META_PIXEL_ID`. It runs on the home page only.
```bash
npx netlify-cli env:set META_PIXEL_ID "1204262092541108"
```

## Check after the first deploy
1. The home page and `/ar` open.
2. Send a test request, find it in the CRM and open its preview.
3. Record a test payment, then cancel it.
4. `/admin/backups` lists a backup after your first change.

## Good to know
- The database is one SQLite file kept in Netlify Blobs. It suits a small team; every change rewrites the file,
  so if you reach thousands of leads or many people working at once, move to a database server.
- Your local `data` folder is not uploaded: the live site starts empty.
- Download a backup from `/admin/backups` every week and keep it somewhere else.
- With your own domain, add it in Netlify, then `env:set BASE_URL "https://your-domain"` and deploy again.

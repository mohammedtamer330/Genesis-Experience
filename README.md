# Genesis'27 Conference Experience

Delegate site, control room (`/admin`) and stage screen (`/stage`). Plain HTML, CSS and JavaScript, one Vercel function, one Postgres database.

## Deploy on Vercel
1. Import this repository as a new Vercel project (no framework, no build command).
2. Storage → Create Database → Neon (free plan, region Frankfurt) and connect it to the project. This adds `DATABASE_URL`.
3. Settings → Environment Variables → add `SETUP_CODE` (8 characters or more, keep it private).
4. Redeploy.
5. Open the site, choose "First time: create the OCP account" and enter the setup code.

Tables are created on the first request. Never commit secrets.

## Before the conference
- Control room → Organisers: one account per organiser (each gets a one-time password link).
- Team page, Agenda, JFDI, Side quests: fill in the content.
- Big switches: use the rehearsal clock to test, then "Back to the real clock" and "Clear rehearsal data".
- "Open the site" on 28 January at 09:00.

## Local
```
npm install
npm run dev    # http://localhost:3000, setup code: local-setup-code (data is in memory)
npm test
```

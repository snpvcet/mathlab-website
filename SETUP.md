# MATHLAB Cloudflare Pages starter

This starter includes a responsive public website, Supabase email/password registration and login, a student dashboard, and Razorpay order/signature-verification endpoints. It is a foundation: live services are disabled until you add your own credentials and complete the checks below.

## Stage 1 — Create the Supabase project (free tier may be sufficient initially)
1. Create a project at https://supabase.com/ and choose a strong database password.
2. In Project Settings → API, copy the Project URL and anon/public key.
3. Open `app.js`. Replace `YOUR_SUPABASE_PROJECT_URL` and `YOUR_SUPABASE_ANON_KEY`.
4. In Supabase → SQL Editor, run the complete contents of `supabase/schema.sql`.
5. In Authentication → URL Configuration, add your eventual Cloudflare Pages URL to Site URL and Redirect URLs. For local preview, also add `http://localhost:8788`.
6. In Authentication → Providers, enable Email. Decide whether email confirmation is required and configure SMTP before production if you need reliable branded confirmation emails.
7. Test registration and login on the deployed site. Do not use real student data until your privacy notice and account security are ready.

## Stage 2 — Deploy to Cloudflare Pages
1. Create a GitHub repository named `mathlab-website` and upload the contents of this folder (the files inside this folder, not the parent folder).
2. In Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git.
3. Select the repository. Framework preset: None. Build command: leave blank. Build output directory: `/` (or `.` if the UI requests a relative directory). Root directory: `/`.
4. Deploy. Cloudflare assigns a `*.pages.dev` address. Check whether `mathlab.pages.dev` is available; if not, use a close variation such as `mathlab-mathematics.pages.dev`.
5. Every push to the production branch can trigger a new deployment.

## Stage 3 — Add server-side environment variables
In Cloudflare Pages → your project → Settings → Variables and Secrets, add these as encrypted secrets where appropriate:
- `SUPABASE_URL` = project URL
- `SUPABASE_ANON_KEY` = Supabase anon/public key
- `SUPABASE_SERVICE_ROLE_KEY` = Supabase service_role key (SECRET — server only)
- `RAZORPAY_KEY_ID` = Razorpay API key ID
- `RAZORPAY_KEY_SECRET` = Razorpay API secret (SECRET — server only)

Redeploy after adding or changing variables. Never put service_role or Razorpay secret values in `app.js`, GitHub, screenshots, or public messages.

## Stage 4 — Configure Razorpay (do this only after business details and fees are final)
1. Create/verify your Razorpay merchant account and complete its required KYC.
2. Create API keys in Razorpay Dashboard. Start in Test Mode.
3. The sample server has illustrative prices: consultation ₹499, mentoring session ₹999 and MATLAB/Python session ₹799. Edit the `catalog` object in `functions/api/create-order.js` to your approved fees (amounts are paise: ₹499 = 49900).
4. Configure a webhook in Razorpay for payment events and implement webhook signature verification before relying on webhook-based reconciliation. The included checkout verification checks the checkout signature and updates the order record; add webhook reconciliation and refund handling before production.
5. Test successful, failed, cancelled and duplicate payment scenarios in Test Mode. Switch to Live Mode only after verification and compliance checks.

## Stage 5 — Student dashboard
- Registration stores basic profile fields in Supabase Auth user metadata.
- The dashboard reads the signed-in student's rows from `student_projects` and `payments`.
- To assign a project, insert a row into `student_projects` from the Supabase dashboard using the student's Auth user UUID.
- The browser is permitted to read only rows belonging to the signed-in student through Row Level Security. Payment inserts and updates are server-side only.

## Local preview
Install Node.js, then run:
```bash
npx wrangler pages dev .
```
Open the local URL printed by Wrangler. The public pages work immediately. Login requires the Supabase values in `app.js`; payment also requires the server secrets in a local `.dev.vars` file (never commit it).

Example `.dev.vars` (local only):
```text
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_ANON_KEY=YOUR_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
RAZORPAY_KEY_ID=YOUR_TEST_KEY_ID
RAZORPAY_KEY_SECRET=YOUR_TEST_KEY_SECRET
```

## Before public launch
- Replace the placeholder email and confirm the business contact details.
- Finalise service scope, prices, cancellation/refund policy and invoice process.
- Review privacy, terms and applicable Indian legal/tax requirements with a qualified professional.
- Add spam protection, rate limiting, audit logs, webhook reconciliation, password reset flow and support process.
- Use HTTPS only; Cloudflare Pages provides HTTPS on its hosted domain.
- Verify that students can access only their own records.
- Keep a backup and test database recovery.

## Important
This is a deployable starter, not a fully audited payment platform. Do not accept live payments until the server secrets, merchant account, policies, webhook/reconciliation and end-to-end tests are complete. The site should provide legitimate educational mentoring; students must author and understand their own assessed work.

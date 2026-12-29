# Milestone 2 report

## Implemented
- FR/EN on the dashboard, profile, Admin page, sidebar, top bar, state screens and dates.
- Profile: validated name form and password change (asks for the current password).
- Admin: validated create, invite and edit forms; confirmation dialog for role, suspension, activation and deletion; updates are checked so a silently ignored write shows an error.
- Invitations: `supabase/functions/invitations` (active admins only), roles USER/ADMIN, resend, status and expiry, `/accept-invite` page.
- Shared loading, empty and error states; responsive form grid and dialog.
- No migration, no role or data change by this work.

## Tested
FR and EN files have the same keys; static `t("...")` keys exist; no syntax errors or undefined names.

## Not tested
Install, full type check, build, screens, any Supabase call, the Edge Functions, emails, permissions, responsive layout.

## Setup for invitations (test project)
1. `npx supabase functions deploy invitations`
2. `npx supabase secrets set SITE_URL=http://localhost:5173 INVITE_EXPIRY_HOURS=24`
3. Auth URL configuration: allow `http://localhost:5173/accept-invite`.
4. Set the email link (OTP) expiry to 86400 seconds so it matches `INVITE_EXPIRY_HOURS`.
5. Configure custom SMTP: Supabase's built-in email is heavily limited and may not reach outside addresses.

## Limits
- "Accepted" means the link was opened; the person may not have saved a password yet (they can use "Forgot password").
- Invitation list reads the first 1000 accounts.
- No notification centre yet (separate module); only on-screen messages.
- Database gaps from the audit remain (e.g. a suspended admin may keep database rights) until the migration.

## To check by hand
FR/EN then refresh; each Admin button on a test account; invite, accept, resend, expired link; a non-admin on `/admin`; widths 360, 390, 768, 1024, 1440, 1920.

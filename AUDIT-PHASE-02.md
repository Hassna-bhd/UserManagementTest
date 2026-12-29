# Audit, Phase 02 (29 December 2026)

Method: reading the code and SQL. Nothing was run: no dependencies, no Supabase access.

## Current state
React 18 + TypeScript + Vite, React Router, one global CSS file. One table (`Profiles`), roles USER/ADMIN, one Edge Function (`delete-user`).

## Critical
1. `README.md` published test logins **with passwords**, including an admin. Removed now. **Change those passwords or delete the accounts**; older copies still contain them.
2. `Frontend/package.json` was missing, so no install or build was possible. Restored from the lockfile (scripts are mine).
3. Two sources of truth for security: `supabase/security.sql` and the migrations define different `is_admin()` functions and two triggers. In the migration version a **suspended admin keeps admin rights**. The live database may differ from both.
4. With the migration trigger, the documented "promote the first admin" SQL is silently reverted (no `auth.uid()` in the SQL editor).
5. Suspension is enforced mostly in the browser: a suspended user can still read and rename their own profile.
6. Route guard let users in when the profile query failed. Fixed now.

## Other bugs
- `Dashboard.tsx`: a failed profile load or insert leaves "Préparation de ton profil..." forever.
- `Admin.tsx`: list errors are ignored; accounts are created with `signUp` and a password chosen by the admin, not by invitation.
- `ForgotPassword.tsx`: errors are ignored and success is always shown.
- `ResetPassword.tsx`: any signed-in session can use the form; 8-character rule is weaker than at registration.
- No 404 or 403 page. A non-admin opening `/admin` is sent to login.
- Public registration stays open (spec prefers invitations).
- A personal email address is hardcoded in the Dashboard help link.
- Deleting a user is permanent; once history tables exist, prefer suspension.

## Specification coverage
| Area | State |
|---|---|
| Login, password reset | Present, to harden |
| Users admin | Partial: no pagination, invitation, PENDING, detail view |
| Profile | Partial: name only (no phone, avatar, language) |
| Roles ADMIN / MENTOR / INTERN | Missing (USER / ADMIN) |
| Cohorts, tracks, mentorships, projects, tasks | Missing |
| Submissions, private storage, reviews, feedback | Missing |
| Check-ins, reports, notifications, audit logs, CSV | Missing |
| Real progress calculation | Missing |
| FR/EN, React Hook Form, Zod, Recharts | Missing |
| Approved design, responsive shell | Missing |
| Tests | Missing |

Most of Phase 02 is therefore new work on top of your base, not repair.

## Plan
1. Export the live schema, policies and triggers; back up; use a separate test project.
2. Additive migration, **only after your and your mentor's approval**: unify `is_admin()` and the triggers (requiring ACTIVE), let the SQL editor promote an admin, add MENTOR/INTERN and PENDING, add profile columns, convert USER to INTERN once confirmed, report unknown values.
3. Design tokens, shared components, responsive shell, i18n; move the existing pages onto them.
4. Then cohorts/mentorships, projects/tasks, submissions/reviews, tracking, each with its RLS tests.

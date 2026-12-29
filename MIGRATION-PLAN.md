# Migration plan (proposal, nothing applied)

## How USER accounts are used today
From the code: `USER` is the default for anyone who registers or is created on the Admin page. Nothing records whether that person is an intern. Run this in the Supabase SQL editor (counts only, no personal data):

```sql
select role, status, count(*) from public."Profiles" group by 1,2 order by 1,2;
```

Then you and your mentor confirm what each `USER` account is.

## Steps
0. Back up the database and rehearse on a separate test project.
1. Hardening (no role change): one `is_admin()` requiring ACTIVE, one protection trigger, suspended users blocked from updates, SQL-editor promotion of an admin allowed.
2. Allow `MENTOR`, `INTERN` and status `PENDING`; report unknown values before adding check constraints (kept as `text`, to avoid changing the column type now).
3. Add `phone`, `avatar_url`, `preferred_language`, `updated_at`.
4. After confirmation: update only the listed accounts to `INTERN` or `MENTOR`, saving previous roles in a backup table. `ADMIN` is unchanged. No account is deleted.
5. In the same release, replace `'USER'` in the insert policy and in `Dashboard.tsx`, `Profile.tsx`, `Admin.tsx`, `types/profile.ts`.

Rollback: restore roles from the backup table and redeploy the previous frontend.

## Safe schema export
With the Supabase CLI (needs Docker), from the project root:

```sh
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db dump --linked -f schema.sql
```

This dumps structure, not rows; do **not** add `--data-only`. It leaves out the managed `auth` and `storage` schemas, so also run these and copy the results:

```sql
select schemaname, tablename, policyname, cmd, roles, qual, with_check
from pg_policies where schemaname in ('public','storage');

select tgname, pg_get_triggerdef(oid) from pg_trigger
where not tgisinternal and tgrelid = 'auth.users'::regclass;
```

Before sharing, search the output for `key`, `secret`, `Bearer`, `password` and email addresses (webhook triggers can embed tokens). Never send `.env`, the database password, connection strings or the `service_role` key.

# Wonderful & Co — Internship & Mentorship Hub

Gestion des stages et du mentorat (rôles ADMIN, MENTOR, INTERN), en français et en anglais.

## Stack
React 18, TypeScript, Vite, React Router, i18next, React Hook Form, Zod ; Supabase (Auth, PostgreSQL, RLS, Storage, Edge Functions) ; Vercel.

## Installation
```bash
cd Frontend
cp .env.example .env   # renseigner les valeurs
npm install
npm run dev
```
Variables : `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`. La clé `service_role` ne doit jamais figurer dans le frontend ni dans Git.

## Vérifications
```bash
npm test
npm run typecheck
npm run build
```
Tests de base de données : `supabase test db` (environnement local).

## Structure
- `Frontend/Src/` : pages, composants, lib, locales
- `supabase/migrations/` : migrations ordonnées
- `supabase/functions/` : `invitations`, `delete-user`
- `supabase/tests/` : tests pgTAP

## Déploiement
1. Sauvegarder la base, puis appliquer uniquement les migrations manquantes. Vérifier l'historique avant tout `supabase db push` : du SQL exécuté à la main n'y est pas inscrit.
2. Déployer les fonctions : workflow GitHub Actions, ou `supabase functions deploy invitations` et `supabase functions deploy delete-user`.
3. Vercel : répertoire `Frontend`, avec les deux variables ci-dessus.

## Démonstration
`supabase/seed.sql` contient des données fictives, réservées à un projet de test.

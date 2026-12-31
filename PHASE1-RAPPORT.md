# Phase 1 — 31/12/2026 (base 0a55edb, branche fix/phase1-audit)

| Point | État | Preuve | Reste |
|---|---|---|---|
| B1/B2 invitations | PARTIAL | 6 tests Node avec client simulé, réussis | déploiement et invitation réelle |
| S1 confidentialité | PARTIAL | code + pgTAP écrits, NON EXÉCUTÉS | `supabase test db` |
| B4 tâche DONE | PARTIAL | idem | idem |
| B3 rapport hebdomadaire | PARTIAL | idem | idem, essai à l'écran |
| Typecheck, build | NOT VERIFIED | npm ci échoue dans l'environnement | à lancer |

Tests Node : 11/11 réussis (dont 5 existants).

Limites : semaines en UTC ; l'échéance utilise sa valeur actuelle (pas d'historique) ; les anciens rapports ne sont pas recalculés tant qu'on ne les régénère pas ;
un mentor peut encore écrire directement dans weekly_reports (S5 non traité).

## Valider (projet de TEST ou base locale, jamais la production)
    cd Frontend && npm ci && npm test && npm run typecheck && npm run build && cd ..
    supabase start
    supabase db reset      # base LOCALE uniquement
    supabase test db
Déployer les migrations avant le frontend (la page appelle generate_weekly_report).
Déployer `invitations` seulement après validation. `delete-user` n'est pas modifiée.

## Lot 2
S3 (politique d’insertion), « — » au lieu de 0 % sans tâche, index 6.3, .env.example. Migration et pgTAP non exécutés.

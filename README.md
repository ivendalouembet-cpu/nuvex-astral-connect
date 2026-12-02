# Nuvex ASTRAL Connect

Plateforme de commercialisation d'accès Internet (hotspot / FAI local) : plans,
vouchers, revendeurs, facturation. Projet séparé de Nuvex Print, même
organisation Nuvex Technologie.

**Portée de cette première phase (« la base ») :** schéma de données multi-tenant
et module vouchers (plans, génération de lots, export, rédemption de base). Le
portail captif, l'intégration RADIUS, l'adaptateur D-Link DSL-2750B, Nuvex Pay,
le système de commissions revendeurs, le POS, les analytics et la console
d'administration RBAC complète sont des phases ultérieures, hors périmètre ici.

## Stack

- TanStack Start (React 19) + TanStack Router/Query
- Supabase (Postgres + Auth), projet `kgpyjvhhroeslehldwrf` (org Nuvex Technologie)
- Vite 8, Vitest

## Développement local

```bash
npm install --legacy-peer-deps   # un bug connu de npm/arborist nécessite ce flag ici
cp .env.example .env              # puis renseigner SUPABASE_SERVICE_ROLE_KEY
npm run dev
```

`SUPABASE_SERVICE_ROLE_KEY` est **secrète** — serveur uniquement (`src/lib/supabase.server.ts`),
jamais commitée, jamais exposée au bundle client. La clé publishable, elle, est
sans risque et déjà en dur dans `src/lib/supabase.ts`.

## Sécurité des vouchers

Le `code` d'un voucher est imprimable/partageable. Le `secret` associé n'est
**jamais stocké en clair** : seul son hash SHA-256 (`secret_hash`) l'est. Le
secret en clair n'est renvoyé qu'une seule fois, à la création du lot, pour
export CSV immédiat (`createVoucherBatch`). La rédemption (`redeemVoucher`)
compare le hash du secret soumis au hash stocké.

## Scripts

- `npm run dev` — serveur de développement
- `npm run build` — build de production
- `npm run test` — tests unitaires (Vitest)

## Schéma de données

Tables : `organizations`, `org_members` (RBAC : owner/admin/finance/sales_manager/
reseller/agent/cashier/support/auditor), `plans`, `voucher_batches`, `vouchers`,
`voucher_redemptions`, `audit_logs`. RLS activé partout, scoping par organisation
via les fonctions `is_org_member` / `has_org_role`.

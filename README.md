# TaskHive API

NestJS + PostgreSQL backend for a Kenyan AI-training microtask platform.

**Principle: workers never pay to work.** No activation fee, no paid tiers to unlock tasks, no withdrawal fee. Access is earned by passing a free qualification test. Pay comes from clients who need data labelled, and workers withdraw to M-Pesa at a low minimum (default KES 500).

## Run locally

```bash
cp .env.example .env        # set JWT_SECRET
docker compose up -d        # PostgreSQL 16 (or use any local Postgres)
npm install --legacy-peer-deps
npm run start:dev           # http://localhost:3000/api/v1
```

With `SEED=true` the first boot creates demo accounts (`admin@taskhive.local`, `reviewer@taskhive.local`, password from `SEED_PASSWORD`), an 8-question qualification test and a demo project. Turn seeding off and set `DB_SYNC=false` (use migrations) in production.

## How it works

| Step | Endpoint |
| --- | --- |
| Sign up / sign in | `POST /auth/register`, `POST /auth/login`, `GET /auth/me` |
| Free qualification test (3 tries/day, 75% to pass) | `GET /qualification/test`, `POST /qualification/attempts` |
| Browse projects | `GET /projects` |
| Get a task (reserved 30 min) | `POST /projects/:id/next-task` |
| Submit work | `POST /submissions`, `GET /submissions/mine` |
| Reviewer queue and decision | `GET /review/queue`, `POST /review/:id` |
| Wallet and ledger | `GET /wallet`, `GET /wallet/ledger` |
| Withdraw to M-Pesa | `POST /payouts`, `GET /payouts/mine` |
| Admin: projects and tasks | `GET/POST /admin/projects`, `PATCH /admin/projects/:id/status`, `POST /admin/projects/:id/tasks` |
| Admin: payouts | `GET /admin/payouts`, `POST /admin/payouts/:id/mark-paid`, `POST /admin/payouts/:id/reject` |

## Design notes

- **Ledger, not a balance column.** `ledger_entries` is append-only; balance is the sum. A unique index on `(type, refType, refId)` makes double-crediting a submission or payout impossible.
- **Concurrency.** Task claiming uses `FOR UPDATE SKIP LOCKED`; payouts lock the user row so simultaneous requests cannot overspend.
- **Quality control.** Every submission is reviewed by someone other than the worker. Submissions faster than the project's `minSeconds` are flagged and shown first. Rejections require a reason and return the task to the pool.
- **Pay is frozen at submission time** (`payoutKes`), so later rate changes never alter earned work.
- **Money is whole KES integers.**

## Before going live

- **M-Pesa payouts.** `POST /admin/payouts/:id/mark-paid` is a manual step. To automate, integrate Safaricom Daraja B2C (needs a registered business shortcode and Safaricom go-live approval) and call it from `PayoutsService`.
- **Data protection.** Register with the Office of the Data Protection Commissioner (Kenya Data Protection Act, 2019) before collecting personal data.
- **Real clients and rates.** Seed pay rates are placeholders. Set rates per project from actual client contracts.
- Add KYC for payouts, email verification, password reset, audit logs, gold-standard tasks for scoring accuracy, and migrations instead of `DB_SYNC`.

## Tests

```bash
npm test
```

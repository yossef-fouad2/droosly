# Droos Hub — MVP Refocus Plan

A decision + sequencing plan to stop plan-churn and ship a thin end-to-end slice.
Product model is locked by the owner: a **package** is the purchased unit (teacher
labels it monthly or by chapter), a real payment gateway is required (students pay
digitally, not cash), and the product is multi-tenant SaaS (any teacher self-signs-up
and gets their own space).

## Situation assessment (why this plan exists)

- Features are NOT overengineered: packages, payment gateway, and multi-tenancy are all required by the market and the business model. They stay.
- The overengineering is in **process**: three contradictory plan docs (~900 lines) and elaborate data-preservation rituals for a database that has no real data.
- The code reality is small and partly broken (see Current State), and the core business entity — the `packages` table — does not exist in the schema.

## Locked product decisions

- Hierarchy: `workspace -> course -> package -> lesson -> video`. A **package** is the sellable unit: an ordered bundle of lessons inside a course. "Monthly" vs "chapter" is only a label/slicing choice by the teacher — the entity, schema, and entitlement rules are identical for both.
- The student buys a **package** tied to a dated academic term. Buying one package does not unlock another. **Access expires at the academic term end regardless of label** (monthly or chapter); students re-buy next term. This preserves recurring revenue and the term-reset model.
- A package is purchasable only once the teacher **publishes/opens** it. A past or current published package stays buyable at any time while the term is active (a student can buy an earlier package later; access still runs to term end). A not-yet-published package is not purchasable. There is no separate "buy ahead" rule beyond publish state.
- Multi-tenant SaaS: any teacher can self-register and create their own workspace (space). Centers / multiple staff teachers are DEFERRED (solo owner = instructor for MVP).
- Payment is one-off gateway purchase per package (not recurring billing, not redemption codes, not manual grants as the primary flow).
- Egyptian market gateway: **Paymob** is the default recommendation (standard local provider). Confirm merchant/fund-recipient before go-live; sandbox first.

## Assumption to confirm

- **The dev database is disposable** (audit found no deployed data, no real users). This plan uses a clean migration reset. If a real DB exists anywhere, replace Task 2 with a reconcile/backfill path instead.

---

## Current state (verified from code, 2026-10-09)

Backend `apps/backend/src`:
- Auth works: `POST /auth/signup`, `/login`, `/tokenIsValid`, JWT via `requireAuth` → `req.userId`.
- Mounted routes: `/auth`, `/users` (only a stubbed `GET /users/me`), `/categories` (list), `/courses` (CRUD).
- `GET /users/me` returns a hardcoded stub, not the authenticated user.
- `courses.service.ts` `deleteCourse` hard-deletes; soft-delete column is misconfigured.
- `workspaces.service.ts` has `getWorkspaceByOwner`; `workspaceAuth` middleware exists. No workspace routes.
- `lessons.service.ts` is empty (0 bytes). No enrollment/video/payment logic anywhere.

Schema (`src/db/schema.ts`) defects:
- `courses.deletedAt` is `defaultNow().notNull()` (schema.ts:41) — breaks soft delete.
- `courses.workspaceId` (schema.ts:38) exists in code but NOT in migrations; latest snapshot still has `instructor_id` and no `workspaces` table → app crashes on course create against a migrated DB.
- `enrollments` keyed on `(userId, courseId, termId)` (schema.ts:107) — must become package-based.
- `enrollments.termId` has no FK to `terms` (schema.ts:101).
- No `packages` table — the purchased unit is unmodeled.

Migrations (`apps/backend/drizzle`):
- Journal lists 10 migrations (0000–0009); only 8 SQL files exist (0005, 0007 missing).
- `0000` is leftover pharmacy-template tables.
- `0002` and `0003` both `ADD COLUMN "category"` → fresh replay fails.
- No `drizzle-baseline` directory.

Other:
- No test runner, no `test` script in `package.json`. `app.ts` importable but `index.ts` listens on hardcoded 8000.
- Frontend `apps/webapp/frontend` is the default Next.js starter. No Flutter app exists.

---

## Plan

### Task 1 — Consolidate the plans (DONE)
- This file (`IMPLEMENTATION_PLAN.md`) is the single source of truth.
- `MVP_GAP_REVIEW.md` and `TEACHER_CENTER_WORKSPACES_PLAN.md` have been deleted to avoid confusion. The old `IMPLEMENTATION_PLAN.md` (redemption-code / no-gateway model) was replaced by this document.
- Data-preservation ceremony (backup/restore rehearsal, legacy-timestamp audits, populated-DB reconciliation) is dropped because the DB is disposable. Keep only: reproducible baseline + seed replay on an empty DB.

### Task 2 — Fix the schema and reset the migration baseline
Model the business correctly, then generate ONE clean baseline.
- Add `packages` table: `id`, `courseId -> courses.id`, `termId -> terms.id`, `title` (teacher-facing label, e.g. "October" or "Chapter 1: Kinematics"), `orderIndex` (ordering within the course/term), `priceMinor` (integer EGP minor units, positive), `publishedAt` (nullable; set = available for sale), `archivedAt` (nullable, no default), `createdAt`. Unique on `(courseId, termId, orderIndex)`. This models monthly OR chapter packages with no schema difference. A package is purchasable only when `publishedAt` is set, `archivedAt` is null, and the term is active.
- Repoint `lessons` to a package: add `packageId -> packages.id` (lessons belong to the purchased unit). Keep `videoId` relation.
- Repoint `enrollments` to the package: replace `courseId` with `packageId -> packages.id`; keep `userId`, `enrolledAt`, `validFrom`, `validUntil`, `status` (active/revoked); add FK on `termId -> terms.id` (or derive term through package and drop the loose `termId`). Snapshot `validUntil` from the term end at purchase time.
- Fix `courses.deletedAt`: nullable, no default.
- Confirm `courses.workspaceId` is the ownership path (drop any `instructor_id` remnants); owner of the workspace is the instructor for MVP.
- Reset migrations: remove the broken `drizzle/` chain (pharmacy `0000`, duplicate category adds, missing 0005/0007), generate a single fresh baseline into the active migrations dir, and port the 20-category + terms seeds. Verify it replays cleanly on an empty DB.
- Do NOT run migrations on app boot; keep it an explicit step.

### Task 3 — Make the backend testable + fix identity
- Separate `app` export from `listen()`; respect configured `PORT`; add DB-pool teardown for tests.
- Add `vitest` + `supertest` + a `test` script. Require an explicitly isolated test database; fail closed if it points at the app DB.
- Fix `GET /users/me` to return the authenticated user's safe profile from the DB.
- Standardize errors through `AppError` (invalid input, auth, malformed JSON, unknown route, constraint conflict). Ensure handlers read `req.validated.body/query/params`.
- Baseline HTTP smoke tests: invalid/missing token, malformed JSON, unknown route.

### Task 4 — Workspace self-signup (the SaaS entry point)
- `POST /spaces`: authenticated teacher creates their own workspace (owner + status server-controlled; name/slug/branding from validated input). This is open self-service for the MVP target (any teacher), not operator-allowlisted.
- `GET /spaces/:slug` public branding; `PATCH /spaces/:slug` owner-only branding; `GET /users/me/spaces`.
- Resolve ownership from the DB, never from JWT claims.

### Task 5 — Course + package CRUD (workspace-scoped)
- Move course routes under `/spaces/:slug/courses` and nested `/:courseId/packages`.
- Fix existing course defects: remove PATCH self-FROM, remove DELETE body validation, reject empty/forbidden PATCH, preserve omitted fields, validate IDs/references/prices/pagination.
- Archive instead of delete (204; hide archived from public catalog, keep for owners/library).
- Keep bindings immutable (course can't move workspace; package can't move course/term via ordinary PATCH).
- Retire the old global `/courses` router once nothing uses it.

### Task 6 — Access-check service + student library
- One access-check service: exact package + active workspace + active enrollment + `validFrom <= now < validUntil`. Inject the clock for boundary tests.
- No self-enrollment endpoint; access is granted only by the verified-payment path (Task 7).
- `GET /users/me/enrollments`: caller's purchased packages + history. Owning one package never unlocks the whole course.
- Protected lesson metadata resolves through the package; never expose raw storage keys.
- Tests: owned package succeeds / unowned package fails (incl. direct lesson IDs), future/exact-expiry/revoked/archived/suspended cases.

### Task 7 — Payment gateway (required; cannot be dropped)
- Confirm gateway (Paymob recommended), merchant/fund recipient, and refund policy before go-live. Build against sandbox first.
- `POST` server-side checkout: authenticate student, snapshot package identity + price + currency + advertised term expiry; reject **unpublished packages**, archived/unavailable packages, inactive terms, and already-owned content.
- Store orders + payment attempts/events with unique provider transaction/event IDs (forward migration, not a baseline rewrite).
- Verify payment independently (HMAC/signature + confirmation); match amount/currency/merchant/order/package. Redirects never authorize access.
- Fulfill atomically + idempotently: record success and grant package access together; retries/concurrent callbacks don't duplicate grants or extend expiry.
- Authenticated order-status endpoint + reconciliation for paid-but-unfulfilled.
- Tests: spoofed callbacks, mismatched amounts, duplicates, out-of-order events, DB failure, retries, refunds, exact term-end.

### Task 8 — Video delivery (start simple, protect later)
- MVP: private storage + short-lived signed playback URL issued ONLY after the access-check passes. Plain upload path acceptable to start.
- DEFER until a real teacher is using it: HLS transcoding + ffmpeg job queue, AES-128 encryption, two-device cap + 14-day cooldown, single concurrent session, watermark, resumable multipart uploads. These are the content-protection gold-plating that is currently delaying the MVP — do not build them before the purchase→watch loop works.

### Task 9 — Thin web slice + pilot
- Next.js: teacher signup/login, create space, create course + package, upload a lesson; student browse, buy (sandbox gateway), library, player. Arabic/RTL from the start.
- Pilot with ONE teacher + 10–20 students once the full loop works end-to-end without Postman/manual DB edits.
- Flutter app is deferred until the web loop is validated.

---

## Sequencing rationale

1 → 2 → 3 unblock everything (one plan, a schema that models the business, a way to prove changes).
4 → 5 → 6 build the tenant + catalog + entitlement core.
7 is the gate that makes it a real product (payment can't be deferred for this market, but it comes after the entitlement model exists so fulfillment has something to grant).
8 starts intentionally minimal; the heavy protection work is explicitly deferred — this is where the previous overengineering lived.
9 validates with a real teacher before any further infrastructure.

## Risks / watch-items

- Migration reset is safe ONLY if the DB is truly disposable. Confirm before deleting `drizzle/`.
- Payment correctness (idempotent fulfillment, independent verification) is the highest-risk code; it needs the most tests.
- Deferring content protection is a deliberate tradeoff: communicate to the teacher that early video is not piracy-proof.
- Security: workspace self-signup and all nested resource lookups must enforce tenant isolation (wrong-workspace IDs → 404), and no endpoint should trust JWT role claims over DB ownership.

## Validation

From repo root after Task 3 adds the test script:

```powershell
npm --prefix apps/backend run type-check
npm --prefix apps/backend run build
npm --prefix apps/backend test
```

Add web lint/build when Task 9 starts. Run migrations explicitly from `apps/backend` against an isolated target; never via `drizzle-kit push` as a substitute for migration verification, and never on app boot.

## Status

This is the active, canonical plan. Confirm the disposable-DB assumption, then implement Task 2 onward in order. Task 1 (consolidation) is already done.

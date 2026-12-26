# Droos Hub — Canonical MVP & Implementation Plan

> **Single source of truth.** Previous plans (`IMPLEMENTATION_PLAN.md`, `MILESTONES.md`, `FRONTEND_TODO.md`) have been archived under `docs/old-plans/`.
>
> - **Current phase:** Phase 0 (not started)
> - **Last updated:** 2026-12-18
> - **Target pilot market:** Independent teachers & tutors in Egypt (Arabic/RTL first)

---

## 1. Product Goal & North Star

Droos Hub is a **Shopify-like multi-tenant SaaS for teachers and instructors in Egypt**.
Each teacher gets **their own isolated workspace (their own mini-platform)** where:

1. **Online students** visit their teacher's workspace link, buy monthly or chapter content packages (via an Egyptian payment gateway — TBD in D5 — supporting cards, Vodafone Cash, InstaPay, Fawry/wallets), watch uploaded lessons, and solve quizzes/homework.
2. **Offline (in-person / center) students** already pay the teacher in cash; they join their teacher's workspace group/package (via join code or teacher grant — no online checkout required) to receive and submit **quizzes and homework** (plus optional supplementary lessons).

### What Droos Hub Is NOT
- **Not a Udemy-style marketplace.** Students **never** browse, search, or compare other teachers on the platform. Every student storefront and library is strictly scoped to one teacher's workspace to eliminate teacher fear of competition.

---

## 2. Locked Product & Engineering Rules

Do not re-open these unless real pilot data forces a change:

- **Strict workspace isolation:** Every public storefront read, course, package, lesson, quiz, homework, and student library query is scoped to a single `workspaceId`. **No global cross-teacher `GET /courses` catalog.**
- **Solo teacher per workspace (MVP):** One workspace per teacher (`ownerId` unique). Multi-teacher centers, assistants, and custom roles are deferred.
- **Hierarchy:** `workspace → course → package → lessons (video | quiz | homework)`.
  - The **package** is the sellable / assignable unit. A teacher uses it for a monthly bundle, a chapter bundle, or an offline class group.
- **Flexible package expiry (Egypt-fit, no auto-debit):**
  - Auto-recurring subscriptions fail on Egyptian mobile wallets (Vodafone Cash, InstaPay, Fawry).
  - Instead, sell **one-off passes** where each package sets its access rule:
    - **Fixed duration** (e.g., `accessDurationDays = 30` for monthly passes), **or**
    - **Term end** (`accessDurationDays = null` → expires at `term.endsAt`).
  - Snapshot `validUntil` onto the `enrollments` row when access is granted/purchased.
- **Unified access (`enrollments`):** Both online buyers (`source: "payment"`) and offline students (`source: "join_code" | "teacher_grant"`) write to the same `enrollments` table and pass through one `canAccess(userId, packageId)` check.
- **Payments:** Provider-agnostic one-off checkout (gateway TBD in D5; sandbox first, and gateway/merchant/fund-recipient/refund policy confirmed before real money).
- **Auth & CORS:** `Authorization: Bearer <JWT>` (already decided). `localStorage` for web pilot (revisit before live money); CORS uses an explicit origin allowlist (no `credentials: true`).
- **Migrations:** Explicit Drizzle migrations committed to Git (`db:generate` / `db:migrate`). Never `drizzle-kit push`, never auto-migrate on app boot.

---

## 3. MVP Scope — In vs. Out

| In MVP (Must Ship) | Out of MVP (Defer Post-Pilot) |
|---|---|
| Isolated teacher storefront (`/s/:slug`, branding, bio, subject, contact link) | Global marketplace / browse-all-teachers discovery |
| Workspace-scoped courses & packages (draft / publish / archive) | Auto-recurring card subscriptions |
| Video lessons (private storage + short-lived signed playback URLs) | Encrypted HLS, FFmpeg job queue, AES-128, device caps, watermarks (`apps/backend/docs/VIDEO_PROTECTION_GUIDE.md`) |
| MCQ quizzes (auto-graded server-side) + homework assignments (prompt/attachment + student submission + teacher score/feedback) | Native Flutter app (validate Arabic/RTL mobile web first) |
| Offline student onboarding (package join code + teacher manual grant/revoke) | Multi-teacher centers, staff roles, custom domains |
| Unified `canAccess` + workspace-scoped student library | Live classes, interactive whiteboards, question banks, anti-cheat timers |
| One-off online checkout (gateway TBD in D5) + webhook signature verification + atomic idempotent fulfillment | Complex analytics / parent portals |
| Thin Arabic/RTL mobile-first web app piloted with 1 real teacher + 10–20 students | |

---

## 4. Progress Overview

| Phase | Goal | Depends On | External Blocker | Status |
|---|---|---|---|---|
| **Phase 0** | Stabilize foundation & clean schema baseline | — | None | [ ] |
| **Phase 1** | Isolated teacher workspace & storefront (Shopify core) | Phase 0 | None | [ ] |
| **Phase 2** | Content engine: video lessons + quizzes & homework | Phase 1 | None | [ ] |
| **Phase 3** | Unified `canAccess` + offline students loop | Phase 2 | None | [ ] |
| **Phase 4** | Thin Arabic/RTL web slice + offline teacher pilot | Phases 1–3 | None | [ ] |
| **Phase 5** | Online checkout & atomic idempotent fulfillment | Phase 3 | D5 (gateway choice + merchant/payout/refund policy) | [ ] |
| **Phase 6** | Online paid pilot & post-pilot hardening | Phases 4–5 | D5 | [ ] |

> **Why Phases 2–4 come before online payments (Phase 5):**
> Onboarding a real Egyptian teacher with their existing **offline center students** (isolated workspace + quizzes/homework via join code) validates the core product immediately with **zero payment/legal blocker (D5)**, while building the exact `enrollments` + `canAccess` core that whichever payment gateway we pick plugs into in Phase 5.

---

## 5. Verified Codebase Starting Point (2026-12-18)

What is **already working** in `apps/backend`:
- Express 5 app (`src/app.ts`), Postgres connection with retry (`src/db/index.ts`), JWT auth (`/auth/signup`, `/auth/login`, `requireAuth`).
- Shared validation (`src/middleware/validate.ts`) and error funnel (`AppError` + `errorHandler`).
- Initial workspace endpoints (`POST /spaces`, `PATCH /spaces/:slug`), `package.service.ts`, and `node --test` tests (`tests/packages.test.js`, `tests/workspaces.test.js`).

Known **drift & bugs to clear in Phase 0** (do not build on top of these):
1. `src/db/schema.ts` is out of sync with `drizzle/0000_special_gorilla_man.sql` (`workspaces.category_id` missing in SQL; `courses.category_id` vs `grade_level_id`; `packages.order_index` nullability mismatch).
2. `gradeLevels` in `src/db/schema.ts` has erroneous `startsAt`/`endsAt` columns (dates belong on `terms`, not grade levels), and `src/db/seed.ts` builds `gradeLevelData` but **never inserts it** in `seed()`.
3. `src/routes/courses.ts` reads `req.validated` directly instead of `req.validated.{query,params,body}` (unlike `src/routes/workspaces.ts`), breaking course routes at runtime.
4. `GET /courses` in `src/routes/courses.ts` + `src/services/courses.service.ts` is a global cross-teacher catalog (Udemy behavior) and must be replaced by workspace-scoped routes.
5. `src/app.ts` has no `cors` middleware (even though `cors` is installed in `package.json`) and applies `requireAuth` across all of `/spaces` (blocking public storefront reads).
6. `GET /users/me` (`src/routes/users.ts`) is still a hardcoded stub; `/auth/signup` and `/auth/login` return raw `{ error: "..." }` instead of `AppError`.
7. `src/routes/package.ts` is an empty unmounted stub; `src/services/lessons.service.ts` is empty; `DELETE /courses/:id` still has body validation; `bcryptjs` / `@types/bcryptjs` are unused dead deps.
8. `apps/webapp/frontend` was deleted in `b860470` (fresh Next.js app will be scaffolded in Phase 4).

---

## 6. Implementation Order & Checklist

> **How each phase ends (no soft "done"):**
> 1. Every checkbox in the phase is ticked.
> 2. Run the backend checks from `apps/backend`. The first command works from anywhere in this checkout:
>    ```bash
>    cd "$(git rev-parse --show-toplevel)/apps/backend"
>    npm run type-check
>    npm run build
>    npm test
>    ```
>    *(Once Phase 4 starts, also run `npm run build` from `apps/webapp/frontend`.)*
> 3. New behavior is exercised once by hand (curl / Postman / browser).
> 4. Clean commit (and tag `p0` … `p6`).

---

### Phase 0 — Stabilize Foundation & Clean Schema Baseline
**Goal:** Clear existing code/schema drift, lock the MVP data model, and get a clean empty-DB replay.  
**Depends on:** Nothing · **Blocks:** Everything

- [ ] **0.1 Confirm micro-decisions D6–D9** in §7 below (defaults are recommended — tick once confirmed).
- [x] **0.2 Clean up `apps/backend/src/db/schema.ts` and reset the single baseline migration:**
  - [x] Remove `startsAt` / `endsAt` from `gradeLevels`.
  - [x] Add storefront fields to `workspaces` (`bio`, `contactPhone` / WhatsApp, optional `avatarUrl`) and enforce 1 workspace per teacher (`unique(ownerId)` if D8 confirmed).
  - [x] Add `accessDurationDays` (nullable integer `> 0`; `null` = term end) and `joinCode` (nullable unique text) to `packages`.
  - [x] Add `source` (`"payment" | "teacher_grant" | "join_code"`) and `workspaceId` (optional or derived via package) to `enrollments`.
  - [x] Align `packages.orderIndex` nullability cleanly between Drizzle schema and SQL.
  - [x] Delete `apps/backend/drizzle/` and generate **one** clean baseline migration (`npm run db:generate` from `apps/backend`).
- [x] **0.3 Fix `apps/backend/src/db/seed.ts`:**
  - [x] Insert `gradeLevelData` inside the seed transaction alongside `categories` and `terms`.
  - [x] Verify on a completely empty Postgres DB: `db:migrate` → `db:seed` succeeds with zero errors.
- [x] **0.4 Fix existing endpoint bugs & cleanup:**
  - [x] Fix `req.validated` → `req.validated.{query,params,body}` in `src/routes/courses.ts`.
  - [x] Replace hardcoded `GET /users/me` in `src/routes/users.ts` with real DB lookup (safe fields only, never `passwordHash`).
  - [x] Route `/auth/signup` and `/auth/login` errors through `AppError` (`CONFLICT`, `INVALID_CREDENTIALS`) so every endpoint returns `{ error: { code, message, details? } }`.
  - [x] Remove `validate(updateCourseSchema, "body")` from `DELETE`, remove dead `if (!result) {}` / unreachable `if (!existing)`, and remove unused `bcryptjs` / `@types/bcryptjs`.
  - [x] Remove the global cross-teacher `GET /courses` marketplace listing.
- [x] **0.5 Wire CORS in `apps/backend/src/app.ts`:**
  - [x] Register `cors({ origin: allowedOrigins })` from `CORS_ORIGINS` env var (no `credentials: true`).
- [x] **0.6 Add public reference endpoints needed by courses/packages:**
  - [x] `GET /categories`, `GET /grade-levels`, `GET /terms`.
- [ ] **0.7 Baseline tests & manual check:**
  - [ ] Keep `node --test` (already working in `apps/backend/tests/`) or standardize once; add smoke tests for auth errors, `/users/me`, missing/invalid token, and unknown routes.
  - [ ] Verify empty DB → migrate → seed → boot → `signup` → `login` → `GET /users/me`.

**Done when:** Empty DB replays cleanly with subjects, grades, and terms seeded; all backend checks are green; no Udemy global `/courses` listing remains.

---

### Phase 1 — Isolated Teacher Workspace (Shopify Core)
**Goal:** Any teacher signs up, creates their own branded workspace, and publishes courses & packages isolated from every other teacher.  
**Depends on:** Phase 0

- [x] **1.1 Refactor `/spaces` routing in `apps/backend/src/app.ts` & `src/routes/workspaces.ts`:**
  - [x] Move `requireAuth` from router-level to route-level so storefront reads can be public.
  - [x] `POST /spaces` (auth): create the teacher's workspace (server sets `ownerId`; reject if teacher already owns a workspace when D8 applies; slug uniqueness → `CONFLICT`).
  - [x] `GET /users/me/spaces` (auth): return the authenticated teacher's workspace.
  - [x] `GET /spaces/:slug` (**public**): return teacher storefront branding (`nameAr`, `nameEn`, `bio`, `category`, `contactPhone`, `slug`) + **only that workspace's** active (non-deleted) courses and published (non-archived) packages.
  - [x] `PATCH /spaces/:slug` (auth + owner): update branding/bio/contact; wrong owner → `404`.
- [x] **1.2 Workspace-scoped courses (`/spaces/:slug/courses`):**
  - [x] `GET /spaces/:slug/courses` (public — only non-deleted courses in `:slug`).
  - [x] `POST /spaces/:slug/courses` (auth + owner of `:slug`).
  - [x] `PATCH /spaces/:slug/courses/:courseId` (auth + owner; preserve omitted fields; reject empty `{}`).
  - [x] `DELETE /spaces/:slug/courses/:courseId` (auth + owner; soft-delete via `deletedAt`, returns `204`; hidden from public storefront, kept for owners/enrolled students).
- [ ] **1.3 Workspace-scoped packages (`/spaces/:slug/courses/:courseId/packages`):**
  - [ ] `POST` create package (validate `termId` active, `priceMinor >= 0`, optional `accessDurationDays`, unique `orderIndex` per `(courseId, termId)`).
  - [ ] `PATCH` update title / price / `orderIndex` / `accessDurationDays` (keep `courseId` and `termId` immutable).
  - [ ] `POST .../publish` & `POST .../unpublish` (toggle `publishedAt`).
  - [ ] `POST .../archive` (set `archivedAt`, hide from public storefront, keep for owners & existing enrollments).
  - [ ] `POST .../join-code` & `DELETE .../join-code` (generate / rotate / disable offline class join code).
- [ ] **1.4 Isolation tests:**
  - [ ] Prove Teacher A cannot mutate Teacher B's workspace, courses, or packages.
  - [ ] Prove wrong-workspace resource IDs return `404` (no existence leak).
  - [ ] Prove `GET /spaces/:slug` never leaks unpublished/archived packages or another teacher's courses.

**Done when:** A new teacher can create their space, publish a course + package, and `GET /spaces/:slug` renders *only* that teacher's storefront.

---

### Phase 2 — Content Engine: Video Lessons + Quizzes & Homework
**Goal:** Teachers can populate packages with recorded video lessons, auto-graded MCQ quizzes, and homework assignments for both online and offline students.  
**Depends on:** Phase 1

- [ ] **2.1 Content & practice schema (forward migration — never rewrite Phase 0 baseline):**
  - [ ] Extend `lessons` (package items) with `type` (`"video" | "quiz" | "homework"`), `instructions` (nullable text), `attachmentKeys` (nullable jsonb/text[] for PDFs or worksheet images), `isPublished` (boolean default false).
  - [ ] Add `quiz_questions` (`id`, `lessonId`, `prompt`, `optionsJson`, `correctOptionIndex`, `points`, `orderIndex`).
  - [ ] Add `submissions` (`id`, `lessonId`, `userId`, `workspaceId`, `answersJson`, `score`, `maxScore`, `textAnswer`, `attachmentKeys`, `teacherFeedback`, `submittedAt`, `gradedAt`) with unique `(lessonId, userId)` (or versioned if retakes allowed later).
- [ ] **2.2 Minimal video delivery (intentionally simple — no DRM/HLS):**
  - [ ] Configure private S3-compatible storage (e.g., Cloudflare R2; zero public bucket URLs).
  - [ ] Teacher upload endpoint (`POST /spaces/:slug/videos/upload` or presigned PUT + confirm) → stores object + creates `videos` row.
  - [ ] Signed playback endpoint (`GET /spaces/:slug/lessons/:lessonId/playback`) → requires `canAccess` (wired in Phase 3; testable via stub/service in Phase 2) → returns short-TTL signed URL, never `storageKey`.
- [ ] **2.3 Teacher authoring & review endpoints (owner-only, workspace-scoped):**
  - [ ] CRUD lessons inside a package (`video`, `quiz`, `homework`), reorder `orderIndex`, publish/unpublish.
  - [ ] Add / edit / delete `quiz_questions` for a `quiz` lesson.
  - [ ] `GET /spaces/:slug/packages/:packageId/submissions` — list student submissions (auto-graded quiz scores + submitted homework text/files).
  - [ ] `PATCH /spaces/:slug/submissions/:submissionId` — add score/feedback to a homework submission.
- [ ] **2.4 Student content & submission endpoints (workspace-scoped):**
  - [ ] `GET /spaces/:slug/packages/:packageId/lessons` — ordered lesson list (title, type, duration); never leak `storageKey` or `correctOptionIndex`.
  - [ ] `GET /spaces/:slug/lessons/:lessonId` — entitled student gets playback URL OR quiz questions (stripped of `correctOptionIndex`) OR homework prompt/attachment.
  - [ ] `POST /spaces/:slug/lessons/:lessonId/submit` — student submits MCQ answers (auto-grade server-side and return score) or homework submission (text and/or uploaded image/PDF).
- [ ] **2.5 Tests:**
  - [ ] Verify `correctOptionIndex` never appears in any student GET response.
  - [ ] Verify MCQ grading handles all-correct, partial, and empty/wrong answers accurately.
  - [ ] Verify Teacher A cannot access Teacher B's lessons, questions, or submissions.

**Done when:** A teacher can upload a video, create an auto-graded quiz + a homework assignment inside a package, and fetch graded results via API.

---

### Phase 3 — Unified Access (`canAccess`) + Offline Students Loop
**Goal:** One bulletproof entitlement service serving both offline center students (join code / teacher grant) and future online buyers.  
**Depends on:** Phase 2

- [ ] **3.1 Single entitlement service `canAccess(userId, packageId, now?)`:**
  - [ ] Verify: package is published & `archivedAt` is null + workspace active + `enrollments` row exists with `status = "active"` (regardless of whether `source` is `payment`, `join_code`, or `teacher_grant`) + `validFrom <= now < validUntil`.
  - [ ] Helper `computeValidUntil(pkg, term, now)`: returns `now + pkg.accessDurationDays` if set, otherwise `term.endsAt`.
  - [ ] Inject `now` clock parameter for clean boundary tests.
- [ ] **3.2 Wire `canAccess` into all Phase 2 student endpoints** (playback, lesson detail, quiz/homework submission — block direct `lessonId` bypass).
- [ ] **3.3 Student library endpoint:**
  - [ ] `GET /users/me/enrollments` (optional `?workspaceSlug=` filter) — returns active & expired packages with `validUntil` and workspace branding.
- [ ] **3.4 Offline student onboarding (zero payment-gateway dependency):**
  - [ ] `POST /spaces/:slug/packages/:packageId/join` — authenticated student submits the package's active `joinCode` → creates active `enrollments` row (`source: "join_code"`, snapshotted `validUntil`); reject invalid/disabled code or already-active enrollment cleanly.
  - [ ] `POST /spaces/:slug/packages/:packageId/grants` — teacher manually grants access by student email (or phone) (`source: "teacher_grant"`).
  - [ ] `DELETE /spaces/:slug/packages/:packageId/enrollments/:enrollmentId` — teacher revokes access (`status: "revoked"`).
  - [ ] `GET /spaces/:slug/packages/:packageId/students` — teacher views roster of enrolled online & offline students.
- [ ] **3.5 Entitlement boundary tests:**
  - [ ] Active enrollment ✓ / unowned ✗ / direct `lessonId` bypass ✗ / wrong workspace ✗ / future `validFrom` ✗ / exact `validUntil` ✗ / revoked ✗ / archived package ✗ / fixed-days expiry ✓ / term-end expiry ✓.

**Done when:** Every access boundary has a passing test, and an offline student can join via code, watch/take a quiz, and appear in the teacher's roster & submissions.

---

### Phase 4 — Thin Arabic/RTL Web Pilot (Early Real-Teacher Validation)
**Goal:** Put a real mobile-first Arabic web app in front of 1 Egyptian teacher + 10–15 offline students *before* spending weeks on payment edge cases.  
**Depends on:** Phases 1–3

- [ ] **4.1 Scaffold fresh `apps/webapp/frontend` (Next.js App Router + Tailwind):**
  - [ ] Configure Arabic RTL (`dir="rtl"`, `lang="ar"`, clean Arabic font) from day one.
  - [ ] Add `apiFetch` client using `NEXT_PUBLIC_API_URL`, Bearer token, and typed `{ error: { code, message, details } }` handling.
- [ ] **4.2 Teacher Studio UI:**
  - [ ] Signup / login → create workspace (slug, Arabic/English name, subject, bio, WhatsApp number).
  - [ ] Create course → create package → upload video lesson, create MCQ quiz, create homework.
  - [ ] One-tap copy for storefront link (`/s/:slug`) and offline class join code/link (ready to paste into WhatsApp groups).
  - [ ] Student roster + quiz/homework submissions & grading view.
- [ ] **4.3 Isolated Student Storefront UI (`/s/[slug]`):**
  - [ ] Teacher-branded storefront page (zero links to other teachers).
  - [ ] Join package via invite code/link → student workspace library.
  - [ ] Watch video lesson, solve MCQ quiz (instant score), view & submit homework (text or photo upload) on mobile.
- [ ] **4.4 Offline pilot run:**
  - [ ] Onboard 1 real Egyptian teacher + 10–15 of their real offline students with zero Postman or manual DB edits.
  - [ ] Capture friction points before wiring live payments.

**Done when:** A real teacher shares their workspace/join link on WhatsApp, 15 offline students open it on their phones, submit a quiz/homework, and the teacher sees every score in their dashboard.

---

### Phase 5 — Online Payments: Checkout & Atomic Fulfillment
**Goal:** Students buy published monthly/chapter packages online via the chosen Egyptian payment gateway (cards + Vodafone Cash / InstaPay / Fawry) and unlock the exact same `enrollments` + `canAccess` loop.  
**Depends on:** Phase 3 (choose payment gateway in D5 before wiring provider adapter; live money requires full D5)

- [ ] **5.1 Confirm D5:** choose payment gateway (e.g., Paymob, Kashier, Fawry, PayTabs), merchant account, fund recipient (platform vs. teacher payout), and refund policy. *(Start on the chosen gateway's sandbox before live EGP.)*
- [ ] **5.2 Payment schema (forward migration):**
  - [ ] `orders` (`id`, `userId`, `workspaceId`, `packageId`, `amountMinor`, `currency`, `provider`, `providerOrderId`, `status`, `snapshottedValidUntil`, `createdAt`, `updatedAt`).
  - [ ] `payment_events` (`id`, `orderId`, `providerEventId` unique, `providerTransactionId` unique, `type`, `payloadJson`, `processedAt`).
- [ ] **5.3 Checkout initiation (`POST /spaces/:slug/packages/:packageId/checkout`):**
  - [ ] Reject unpublished/archived packages, inactive terms (if term-bound), `priceMinor <= 0`, or already actively enrolled students.
  - [ ] Snapshot package identity, `priceMinor`, currency (`EGP`), and computed `snapshottedValidUntil` server-side.
  - [ ] Return provider checkout URL + `orderId`.
- [ ] **5.4 Webhook verification & idempotent atomic fulfillment:**
  - [ ] Verify provider webhook signature + server-to-server confirmation; verify amount, currency, merchant, order, and package.
  - [ ] **Redirects never grant access.** Expose `GET /orders/:id` for authenticated status polling + reconciliation path for paid-but-unfulfilled orders.
  - [ ] Single DB transaction: record payment success + insert `enrollments` row (`source: "payment"`, `validUntil = snapshottedValidUntil`). Retries/concurrent callbacks must be strictly idempotent (never duplicate or extend `validUntil`).
  - [ ] Handle refund/void events by revoking the enrollment.
- [ ] **5.5 Payment test suite:**
  - [ ] Spoofed signature rejected, tampered amount rejected, 5× duplicate callback → exactly 1 enrollment with unchanged `validUntil`, out-of-order events handled safely, DB failure mid-fulfill + retry recovers cleanly, refund revokes access.

**Done when:** Sandbox checkout unlocks a package in the student's library and replaying the webhook 5× leaves exactly one enrollment.

---

### Phase 6 — Online Paid Pilot & Post-Pilot Hardening
**Goal:** Run the full paid online loop with real money, harden operational essentials, and decide what to invest in next based on real usage.  
**Depends on:** Phases 4 & 5

- [ ] **6.1 Connect online checkout & order status polling into `/s/[slug]` web storefront.**
- [ ] **6.2 Pre-revenue security & ops pass:**
  - [ ] Review JWT storage (keep `localStorage` vs. move to BFF/`httpOnly` cookie before real money).
  - [ ] Rate-limit `/auth/*`, `/join`, and `/checkout` endpoints.
  - [ ] Automated DB backups + structured logging + error tracking.
- [ ] **6.3 Online paid pilot:** 1 real teacher + 10–20 paying online students end-to-end on mobile web.
- [ ] **6.4 Post-pilot roadmap (only build what pilot teachers actually pull for):**
  - [ ] Wildcard subdomains (`{slug}.drooshub.com`) & custom domains.
  - [ ] Video anti-piracy upgrades (`apps/backend/docs/VIDEO_PROTECTION_GUIDE.md`) — only if sharing/piracy actually happens.
  - [ ] Flutter mobile app.
  - [ ] Multi-teacher centers & assistant accounts.

---

## 7. Decision Log

| ID | Decision | Status | Choice / Recommendation |
|---|---|---|---|
| **D1** | Is the dev DB disposable? | **Decided** | **Yes** (clean baseline in Phase 0; forward migrations from Phase 1 onward). |
| **D2** | Do terms have dates? | **Decided** | **Yes** — `startsAt`/`endsAt` on `terms` only (removed from `gradeLevels`). |
| **D3** | Where does price live? | **Decided** | **`packages.priceMinor` only** (`courses.price` dropped). |
| **D4** | Token transport? | **Decided** | **`Authorization: Bearer`** (`localStorage` for pilot, revisit in Phase 6; no CORS `credentials: true`). |
| **D5** | Payment gateway choice, merchant account, fund recipient & refund policy | **Open** | Gateway not chosen yet; needed before **Phase 5 adapter / Phase 6 live money** (does not block Phases 0–4). |
| **D6** | Monthly package expiry rule | **Confirm in 0.1** | **Recommended:** per-package `accessDurationDays` (e.g., `30` days for monthly; `null` = `term.endsAt`). |
| **D7** | Offline student onboarding | **Confirm in 0.1** | **Recommended:** package `joinCode` (shareable on WhatsApp) **plus** teacher manual grant/revoke. |
| **D8** | Workspaces per teacher in MVP | **Confirm in 0.1** | **Recommended:** **1 workspace per teacher** (`unique(ownerId)` on `workspaces`). |
| **D9** | Quiz & homework v1 scope | **Confirm in 0.1** | **Recommended:** auto-graded MCQ quizzes + homework (instructions/PDF + student submit + teacher score/feedback). |

---

## 8. Anti-Churn Working Rules

1. **Work one phase at a time.** Find the first unchecked box in the current phase; ignore later phases until it is ticked.
2. **Never rewrite migrations after Phase 0.** Every schema change from Phase 1 onward is a forward migration committed to Git.
3. **Keep the UI early (Phase 4).** Don't disappear into backend abstractions for months without putting screens in front of a real teacher.
4. **Protect teacher trust first.** Every new route must answer: *"Does this guarantee Teacher A's students and data stay strictly inside Teacher A's workspace?"*
5. **Archive, don't accumulate plans.** If strategy shifts after the pilot, update this file directly rather than spawning parallel plan docs.

# Backend Gotchas & Patterns

Short reference for non-obvious backend traps in `apps/backend`. Add an entry whenever a quirk costs time or would otherwise cause a silent `500` / data leak.

---

## 1. Drizzle + PostgreSQL `23505` (`unique_violation`)

**Trap:**
- `.onConflictDoNothing({ target: table.colA })` only suppresses conflicts on **`colA`**. If the table has a **second** unique constraint (e.g. `workspaces` has both `slug` and `owner_id`), violating the second one throws an exception instead of returning `[]`.
- `UPDATE` (`PATCH`) has **no** `onConflictDoNothing` in SQL at all — renaming a unique column to an already-taken value always throws.
- Drizzle wraps `pg` errors inside `DrizzleQueryError`, so `error.code` is undefined on the top-level error — the real Postgres error lives on **`error.cause`**.

**Pattern:**
Unwrap `error instanceof DrizzleQueryError ? error.cause : error`, check `code === "23505"`, switch on `constraint` (e.g. `"workspaces_owner_id_unique"` vs `"workspaces_slug_unique"`), and throw `new AppError("CONFLICT", "...")`. Re-throw everything else so real DB failures still surface as `500`.
*(See `uniqueViolation` in `apps/backend/src/services/workspaces.service.ts`.)*

---

## 2. `validate()` stores parsed data under `req.validated[source]`

**Trap:**
`validate(schema, source)` (`apps/backend/src/middleware/validate.ts`) writes coerced/trimmed output to `req.validated.body`, `req.validated.params`, or `req.validated.query` — **not** `req.validated` directly and **not** mutating `req.body`.

**Pattern:**
Always read `req.validated!.body`, `req.validated!.params`, or `req.validated!.query` in route handlers so Zod's `.trim()`, `.toLowerCase()`, and `z.coerce.number()` actually apply.

---

## 3. Route-level `requireAuth` on mixed public/private routers

**Trap:**
Mounting a router without `requireAuth` (e.g. `app.use("/spaces", workspacesRouter)` so `GET /spaces/:slug` can be public) makes **every** route in that file public unless protected individually. Any handler using `req.userId!` without `requireAuth` will run with `undefined` and either 500 or bypass auth.

**Pattern:**
On mixed routers, put `requireAuth` **first** on every mutating/private route (`POST`, `PATCH`, `DELETE`), before `validate(...)`, so unauthenticated calls fail fast with `401 UNAUTHENTICATED`.

---

## 4. Wrong-workspace access returns `404`, not `403`

**Trap:**
Returning `403 FORBIDDEN` when Teacher A guesses Teacher B's workspace slug or course/package ID confirms that the resource exists.

**Pattern:**
Scope queries by **both** resource identifier and workspace ownership in the `WHERE` clause (e.g. `WHERE slug = :slug AND owner_id = :userId`). When 0 rows come back, throw `AppError("NOT_FOUND", ...)` (`404`).

---

## 5. `exactOptionalPropertyTypes` + Drizzle nullable columns

**Trap:**
`tsconfig.json` enables `exactOptionalPropertyTypes: true`. Passing `{ field: undefined }` to Drizzle `.values()` / `.set()` or to optional object properties (like `ErrorBody.details`) fails type-checking.

**Pattern:**
Omit undefined keys (or conditionally spread `...(val ? { val } : {})`) instead of setting properties to `undefined`, and use `.nullable()` explicitly in Zod schemas when `null` is valid in Postgres.

---

## 6. npm paths are relative to the current directory

**Trap:** Running `npm --prefix apps/backend uninstall …` inside `apps/backend` can create empty manifests in `apps/backend/apps/backend` instead of changing the real package.

**Pattern:** Run `cd "$(git rev-parse --show-toplevel)/apps/backend"` first, then use plain `npm` commands without `--prefix`. Check `npm prefix` if unsure.

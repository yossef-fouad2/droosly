import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import jwt from "jsonwebtoken";
import { DrizzleQueryError } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";

// Always override the application environment; database calls are mocked below.
process.env.NODE_ENV = "test";
process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:1/workspaces_test";
process.env.JWT_SECRET = "workspaces-route-test-secret";

const { createApp } = await import("../dist/app.js");
const { db } = await import("../dist/db/index.js");
const { courses, workspaces } = await import("../dist/db/schema.js");
const { updateWorkSpace } = await import("../dist/services/workspaces.service.js");

function stubInsert(t, rows = []) {
  const query = {
    values: t.mock.fn(() => query),
    onConflictDoNothing: t.mock.fn(() => query),
    returning: t.mock.fn(async () => rows),
  };
  const insert = t.mock.method(db, "insert", () => query);
  return { insert, ...query };
}

function stubUpdate(t, rows = []) {
  const query = {
    set: t.mock.fn(() => query),
    where: t.mock.fn(() => query),
    returning: t.mock.fn(async () => rows),
  };
  const update = t.mock.method(db, "update", () => query);
  return { update, ...query };
}

test("POST /spaces and PATCH /spaces/:slug", async (t) => {
  const server = createApp().listen(0, "127.0.0.1");
  t.after(async () => {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    await db.$client.end();
  });
  await once(server, "listening");

  const url = `http://127.0.0.1:${server.address().port}/spaces`;
  const token = jwt.sign(
    { id: 42, email: "teacher@example.test" },
    process.env.JWT_SECRET,
  );
  const input = {
    nameAr: "Arabic display name",
    nameEn: "Teacher Physics",
    slug: "teacher-physics",
    categoryId: 3,
  };

  function request(method, path, body, authorization = token) {
    return fetch(url + path, {
      method,
      signal: AbortSignal.timeout(5000),
      headers: {
        "Content-Type": "application/json",
        ...(authorization ? { Authorization: `Bearer ${authorization}` } : {}),
      },
      body: JSON.stringify(body),
    });
  }

  function post(body, authorization) {
    return request("POST", "", body, authorization);
  }

  await t.test("creates a workspace using validated input and the token owner", async (t) => {
    const workspace = { id: 7, ...input };
    const query = stubInsert(t, [workspace]);
    const response = await post({
      nameAr: `  ${input.nameAr}  `,
      nameEn: `  ${input.nameEn}  `,
      categoryId: input.categoryId,
      slug: "  Teacher-Physics  ",
      ownerId: 999,
      id: 999,
      createdAt: "2000-01-01T00:00:00Z",
    });

    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), workspace);
    assert.equal(query.insert.mock.calls[0].arguments[0], workspaces);
    assert.deepEqual(query.values.mock.calls[0].arguments[0], {
      ...input,
      ownerId: 42,
    });
    assert.equal(
      query.onConflictDoNothing.mock.calls[0].arguments[0].target,
      workspaces.slug,
    );
  });

  await t.test("rejects missing or invalid authentication before inserting", async (t) => {
    const query = stubInsert(t);
    for (const authorization of [null, "invalid-token"]) {
      const response = await post(input, authorization);
      assert.equal(response.status, 401);
      assert.equal((await response.json()).error.code, "UNAUTHENTICATED");
    }
    assert.equal(query.insert.mock.callCount(), 0);
  });

  await t.test("rejects signed tokens without a valid numeric user id", async (t) => {
    const query = stubInsert(t);
    for (const payload of [{}, { id: "42" }, { id: 0 }, { id: -1 }]) {
      const response = await post(
        input,
        jwt.sign(payload, process.env.JWT_SECRET),
      );
      assert.equal(response.status, 401);
      assert.equal((await response.json()).error.code, "UNAUTHENTICATED");
    }
    assert.equal(query.insert.mock.callCount(), 0);
  });

  await t.test("rejects invalid names and slugs before inserting", async (t) => {
    const query = stubInsert(t);
    const invalidInputs = [
      {},
      { ...input, nameAr: " " },
      { ...input, nameEn: " " },
      { ...input, nameEn: "a".repeat(201) },
      { ...input, slug: "bad slug" },
      { ...input, slug: "-leading" },
      { ...input, slug: "trailing-" },
      { ...input, slug: "a".repeat(64) },
      { ...input, slug: "API" },
    ];
    for (const body of invalidInputs) {
      const response = await post(body);
      assert.equal(response.status, 400);
      assert.equal((await response.json()).error.code, "VALIDATION_FAILED");
    }
    assert.equal(query.insert.mock.callCount(), 0);
  });

  await t.test("returns a conflict when the slug is already taken", async (t) => {
    stubInsert(t);
    const response = await post(input);
    assert.equal(response.status, 409);
    assert.equal((await response.json()).error.code, "CONFLICT");
  });

  await t.test("sends unexpected database failures through the error handler", async (t) => {
    t.mock.method(db, "insert", () => {
      throw new Error("Test database failure");
    });
    const response = await post(input);
    assert.equal(response.status, 500);
    assert.equal((await response.json()).error.code, "INTERNAL");
  });

  await t.test("renames the workspace selected by URL slug and token owner", async (t) => {
    const updated = { id: 7, ...input, slug: "new-space" };
    const query = stubUpdate(t, [updated]);
    const response = await request("PATCH", "/Teacher-Physics", {
      slug: " New-Space ",
      ownerId: 999,
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), updated);
    assert.deepEqual(query.set.mock.calls[0].arguments[0], { slug: "new-space" });
    const predicate = new PgDialect().sqlToQuery(query.where.mock.calls[0].arguments[0]);
    assert.deepEqual(predicate.params, [input.slug, 42]);
  });

  await t.test("GET /spaces/:slug returns public storefront without authentication", async (t) => {
    const storefront = {
      id: 7,
      ...input,
      bio: "Physics tutor",
      contactPhone: "01000000000",
      avatarUrl: null,
    };
    const courseRows = [{ id: 11, title: "Physics 3rd Secondary", description: "Mechanics", gradeLevelId: 12 }];
    const packageRows = [{ id: 21, courseId: 11, termId: 1, title: "October", orderIndex: 1, priceMinor: 50000, accessDurationDays: 30, publishedAt: "2026-10-01T00:00:00Z" }];

    let table;
    const select = t.mock.method(db, "select", () => {
      const query = {
        from: (tbl) => {
          table = tbl;
          return query;
        },
        where: () => query,
        limit: async () => (table === workspaces ? [storefront] : []),
        orderBy: async () => (table === courses ? courseRows : packageRows),
      };
      return query;
    });

    const response = await request("GET", "/Teacher-Physics", undefined, null);

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      slug: storefront.slug,
      nameAr: storefront.nameAr,
      nameEn: storefront.nameEn,
      categoryId: storefront.categoryId,
      bio: storefront.bio,
      contactPhone: storefront.contactPhone,
      avatarUrl: storefront.avatarUrl,
      courses: courseRows,
      packages: packageRows,
    });
    assert.equal(select.mock.callCount(), 3);
  });

  await t.test("GET /spaces/:slug returns 404 for an unknown workspace", async (t) => {
    t.mock.method(db, "select", () => ({
      from: () => ({
        where: () => ({ limit: async () => [] }),
      }),
    }));

    const response = await request("GET", "/missing-space", undefined, null);
    assert.equal(response.status, 404);
    assert.equal((await response.json()).error.code, "NOT_FOUND");
  });

  await t.test("GET /users/me/spaces returns the authenticated teacher's workspaces", async (t) => {
    const spaces = [{ id: 7, ...input }];
    t.mock.method(db, "select", () => ({
      from: () => ({ where: async () => spaces }),
    }));

    const response = await fetch(`http://127.0.0.1:${server.address().port}/users/me/spaces`, {
      signal: AbortSignal.timeout(5000),
      headers: { Authorization: `Bearer ${token}` },
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), spaces);
  });

  await t.test("rejects unauthenticated or invalid edits before updating", async (t) => {
    const query = stubUpdate(t);
    const path = `/${input.slug}`;
    const changes = { nameEn: "Updated Physics" };
    assert.equal((await request("PATCH", path, changes, null)).status, 401);
    assert.equal((await request("PATCH", "/-invalid", changes)).status, 400);
    assert.equal((await request("PATCH", path, {})).status, 400);
    assert.equal(query.update.mock.callCount(), 0);
  });

  await t.test("returns 404 when no workspace matches both slug and owner", async (t) => {
    stubUpdate(t);
    const response = await request("PATCH", `/${input.slug}`, { nameEn: "Updated Physics" });
    assert.equal(response.status, 404);
    assert.equal((await response.json()).error.code, "NOT_FOUND");
  });
});

test("updateWorkSpace", async (t) => {
  const workspace = {
    id: 7,
    nameAr: "Arabic display name",
    nameEn: "Teacher Physics",
    slug: "teacher-physics",
  };

  await t.test("updates only supplied editable fields for the matching slug and owner", async (t) => {
    const updated = { ...workspace, nameEn: "Updated Physics" };
    const query = stubUpdate(t, [updated]);
    const result = await updateWorkSpace(workspace.slug, 42, {
      nameEn: "  Updated Physics  ",
      ownerId: 999,
      id: 999,
      createdAt: "2000-01-01T00:00:00Z",
    });

    assert.deepEqual(result, updated);
    assert.equal(query.update.mock.calls[0].arguments[0], workspaces);
    assert.deepEqual(query.set.mock.calls[0].arguments[0], {
      nameEn: "Updated Physics",
    });
    const predicate = new PgDialect().sqlToQuery(
      query.where.mock.calls[0].arguments[0],
    );
    assert.equal(
      predicate.sql,
      '("workspaces"."slug" = $1 and "workspaces"."owner_id" = $2)',
    );
    assert.deepEqual(predicate.params, [workspace.slug, 42]);
    assert.deepEqual(query.returning.mock.calls[0].arguments[0], {
      id: workspaces.id,
      nameAr: workspaces.nameAr,
      nameEn: workspaces.nameEn,
      categoryId: workspaces.categoryId,
      slug: workspaces.slug,
      bio: workspaces.bio,
      contactPhone: workspaces.contactPhone,
      avatarUrl: workspaces.avatarUrl,
    });
  });

  await t.test("normalizes a renamed slug while targeting the original slug", async (t) => {
    const updated = { ...workspace, slug: "new-space" };
    const query = stubUpdate(t, [updated]);

    assert.deepEqual(
      await updateWorkSpace(workspace.slug, 42, { slug: "  New-Space  " }),
      updated,
    );
    assert.deepEqual(query.set.mock.calls[0].arguments[0], { slug: "new-space" });
    assert.deepEqual(
      new PgDialect().sqlToQuery(query.where.mock.calls[0].arguments[0]).params,
      [workspace.slug, 42],
    );
  });

  await t.test("returns NOT_FOUND when the workspace is missing or belongs to another owner", async (t) => {
    stubUpdate(t);
    for (const [slug, userId] of [["missing-space", 42], [workspace.slug, 99]]) {
      await assert.rejects(
        updateWorkSpace(slug, userId, { nameEn: "Updated Physics" }),
        { name: "AppError", code: "NOT_FOUND", status: 404 },
      );
    }
  });

  await t.test("rejects empty, invalid, and ownership-only updates before querying", async (t) => {
    const query = stubUpdate(t);
    for (const input of [
      {},
      { nameEn: undefined },
      { nameEn: " " },
      { nameAr: " " },
      { slug: "bad slug" },
      { slug: "API" },
      { ownerId: 999 },
    ]) {
      await assert.rejects(updateWorkSpace(workspace.slug, 42, input), {
        name: "AppError",
        code: "VALIDATION_FAILED",
        status: 400,
      });
    }
    assert.equal(query.update.mock.callCount(), 0);
  });

  await t.test("maps direct and Drizzle-wrapped slug uniqueness errors to CONFLICT", async (t) => {
    const query = stubUpdate(t);
    const duplicate = Object.assign(new Error("Duplicate workspace slug"), {
      code: "23505",
      constraint: "workspaces_slug_unique",
    });
    for (const error of [
      duplicate,
      new DrizzleQueryError("update workspaces", [], duplicate),
    ]) {
      query.returning.mock.mockImplementation(async () => {
        throw error;
      });
      await assert.rejects(
        updateWorkSpace(workspace.slug, 42, { slug: "taken-space" }),
        { name: "AppError", code: "CONFLICT", status: 409 },
      );
    }
  });

  await t.test("preserves unrelated database errors", async (t) => {
    const query = stubUpdate(t);
    for (const error of [
      new Error("Test database failure"),
      new DrizzleQueryError(
        "update workspaces",
        [],
        new Error("Connection failed"),
      ),
      Object.assign(new Error("Other constraint conflict"), {
        code: "23505",
        constraint: "other_unique",
      }),
    ]) {
      query.returning.mock.mockImplementation(async () => {
        throw error;
      });
      await assert.rejects(
        updateWorkSpace(workspace.slug, 42, { nameEn: "Updated Physics" }),
        (received) => received === error,
      );
    }
  });
});

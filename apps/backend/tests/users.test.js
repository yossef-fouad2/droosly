import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import jwt from "jsonwebtoken";
import { PgDialect } from "drizzle-orm/pg-core";

// Always override the application environment; database calls are mocked below.
process.env.NODE_ENV = "test";
process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:1/users_test";
process.env.JWT_SECRET = "users-route-test-secret";

const { createApp } = await import("../dist/app.js");
const { db } = await import("../dist/db/index.js");
const { users } = await import("../dist/db/schema.js");

function stubSelect(t, rows = []) {
  const query = {
    from: t.mock.fn(() => query),
    where: t.mock.fn(() => query),
    limit: t.mock.fn(async () => rows),
  };
  const select = t.mock.method(db, "select", () => query);
  return { select, ...query };
}

test("GET /users/me", async (t) => {
  const server = createApp().listen(0, "127.0.0.1");
  t.after(async () => {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    await db.$client.end();
  });
  await once(server, "listening");

  const url = `http://127.0.0.1:${server.address().port}/users/me`;
  const token = jwt.sign(
    { id: 42, email: "teacher@example.test" },
    process.env.JWT_SECRET,
  );

  function get(authorization = token) {
    return fetch(url, {
      signal: AbortSignal.timeout(5000),
      headers: authorization ? { Authorization: `Bearer ${authorization}` } : {},
    });
  }

  await t.test("returns the authenticated user without the password hash", async (t) => {
    const user = {
      id: 42,
      name: "Teacher Physics",
      email: "teacher@example.test",
      createdAt: "2026-12-19T00:00:00Z",
    };
    const query = stubSelect(t, [user]);

    const response = await get();

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), user);
    // The projection is the guarantee: only safe columns are ever selected.
    assert.deepEqual(query.select.mock.calls[0].arguments[0], {
      id: users.id,
      name: users.name,
      email: users.email,
      createdAt: users.createdAt,
    });
    const predicate = new PgDialect().sqlToQuery(
      query.where.mock.calls[0].arguments[0],
    );
    assert.deepEqual(predicate.params, [42]);
  });

  await t.test("rejects a token whose user no longer exists", async (t) => {
    stubSelect(t);

    const response = await get();

    assert.equal(response.status, 401);
    assert.equal((await response.json()).error.code, "UNAUTHENTICATED");
  });

  await t.test("rejects missing or invalid tokens before querying", async (t) => {
    const query = stubSelect(t);
    for (const authorization of [null, "invalid-token"]) {
      const response = await get(authorization);
      assert.equal(response.status, 401);
      assert.equal((await response.json()).error.code, "UNAUTHENTICATED");
    }
    assert.equal(query.select.mock.callCount(), 0);
  });
});

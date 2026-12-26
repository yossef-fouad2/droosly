import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import jwt from "jsonwebtoken";

process.env.NODE_ENV = "test";
process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:1/courses_test";
process.env.JWT_SECRET = "workspace-courses-test-secret";

const { createApp } = await import("../dist/app.js");
const { db } = await import("../dist/db/index.js");

// Keep Express and Drizzle real; only stub the rows returned by PostgreSQL.
function stubQueries(t, ...results) {
  const calls = [];
  t.mock.method(db.$client, "query", async ({ text }, params) => {
    calls.push({ text, params });
    return { rows: results.shift() ?? [] };
  });
  return calls;
}

function assertScopedUpdate({ text, params }) {
  assert.match(text, /^update "courses" set /);
  assert.match(
    text,
    /where \("courses"\."id" = \$2 and "courses"\."workspace_id" = \$3 and "courses"\."deleted_at" is null\)/,
  );
  assert.deepEqual(params.slice(1), [23, 7]);
}

test("/spaces/:slug/courses", async (t) => {
  const server = createApp().listen(0, "127.0.0.1");
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await db.$client.end();
  });
  await once(server, "listening");

  const url = `http://127.0.0.1:${server.address().port}`;
  const path = "/spaces/Teacher-Physics/courses";
  const token = jwt.sign({ id: 42 }, process.env.JWT_SECRET);
  const workspace = [[7, 42]];
  const input = { title: "Mechanics", description: "Motion", gradeLevelId: 3 };
  const writes = [
    ["POST", path, input],
    ["PATCH", `${path}/23`, { title: "Forces" }],
    ["DELETE", `${path}/23`],
  ];

  function request(method, route, body, auth = token) {
    return fetch(url + route, {
      method,
      signal: AbortSignal.timeout(5000),
      headers: {
        "Content-Type": "application/json",
        ...(auth ? { Authorization: `Bearer ${auth}` } : {}),
      },
      body: JSON.stringify(body),
    });
  }

  await t.test(
    "public list scopes both results and count to the slug, active courses and grade",
    async (t) => {
      const calls = stubQueries(
        t,
        workspace,
        [[23, "Mechanics", "Motion", 3, 7]],
        [["3"]],
      );
      const response = await request(
        "GET",
        `${path}?page=2&limit=1&gradeLevelId=3&workspaceId=99`,
        undefined,
        null,
      );
      assert.equal(response.status, 200);
      const { data, pagination } = await response.json();
      assert.deepEqual(data, [{ id: 23, ...input, workspaceId: 7 }]);
      assert.equal(pagination.total, 3);
      assert.equal(pagination.page, 2);
      assert.equal(calls.length, 3);
      assert.match(calls[0].text, /where "workspaces"\."slug" = \$1/);
      assert.equal(calls[0].params[0], "teacher-physics");
      for (const { text, params } of calls.slice(1)) {
        assert.match(
          text,
          /where \("courses"\."workspace_id" = \$1 and "courses"\."deleted_at" is null and "courses"\."grade_level_id" = \$2\)/,
        );
        assert.deepEqual(params.slice(0, 2), [7, 3]);
      }
      assert.deepEqual(calls[1].params.slice(2), [1, 1]);
    },
  );

  await t.test(
    "unknown slug returns 404 before querying courses",
    async (t) => {
      const calls = stubQueries(t, []);
      assert.equal((await request("GET", path)).status, 404);
      assert.equal(calls.length, 1);
    },
  );

  await t.test(
    "invalid slug, pagination or course ID never reach the database",
    async (t) => {
      const calls = stubQueries(t);
      assert.equal((await request("GET", "/spaces/api/courses")).status, 400);
      assert.equal((await request("GET", `${path}?limit=0`)).status, 400);
      assert.equal((await request("PATCH", `${path}/bad`, input)).status, 400);
      assert.equal(calls.length, 0);
    },
  );

  await t.test("every write requires authentication", async (t) => {
    const calls = stubQueries(t);
    for (const [method, route, body] of writes) {
      for (const auth of [null, "invalid"]) {
        assert.equal((await request(method, route, body, auth)).status, 401);
      }
    }
    assert.equal(calls.length, 0);
  });

  for (const [name, rows] of [
    ["missing", []],
    ["another teacher's", [[7, 99]]],
  ]) {
    await t.test(
      `writes to ${name} workspace return 404 without writing`,
      async (t) => {
        const calls = stubQueries(t, ...writes.map(() => rows));
        for (const args of writes) {
          const response = await request(...args);
          assert.equal(response.status, 404);
          assert.equal((await response.json()).error.code, "NOT_FOUND");
        }
        assert.equal(calls.length, writes.length);
        for (const { text, params } of calls) {
          assert.match(
            text,
            /from "workspaces" where "workspaces"\."slug" = \$1/,
          );
          assert.equal(params[0], "teacher-physics");
        }
      },
    );
  }

  await t.test(
    "POST uses the workspace from the slug, not the body",
    async (t) => {
      const calls = stubQueries(t, workspace, [
        [23, "Mechanics", "Motion", 3, 7, null],
      ]);
      const response = await request("POST", path, {
        ...input,
        workspaceId: 99,
        id: 100,
      });
      assert.equal(response.status, 201);
      assert.equal((await response.json()).workspaceId, 7);
      assert.match(calls[1].text, /^insert into "courses"/);
      assert.deepEqual(calls[1].params, ["Mechanics", "Motion", 3, 7]);
    },
  );

  await t.test("PATCH changes only supplied editable fields", async (t) => {
    const calls = stubQueries(t, workspace, [[23, "Forces", "Motion", 3, 7]]);
    const response = await request("PATCH", `${path}/23`, {
      title: " Forces ",
      workspaceId: 99,
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      ...input,
      id: 23,
      title: "Forces",
      workspaceId: 7,
    });
    assertScopedUpdate(calls[1]);
    assert.match(calls[1].text, /set "title" = \$1 where/);
    assert.equal(calls[1].params[0], "Forces");
  });

  await t.test(
    "PATCH rejects empty, unknown-only and invalid updates",
    async (t) => {
      const calls = stubQueries(t, workspace, workspace, workspace);
      for (const body of [{}, { workspaceId: 99 }, { title: " " }]) {
        assert.equal((await request("PATCH", `${path}/23`, body)).status, 400);
      }
      assert.ok(calls.every(({ text }) => text.startsWith("select")));
    },
  );

  await t.test(
    "foreign, missing or deleted courses return 404 on either update",
    async (t) => {
      const calls = stubQueries(t, workspace, [], workspace, []);
      for (const args of writes.slice(1)) {
        assert.equal((await request(...args)).status, 404);
        assertScopedUpdate(calls.at(-1));
      }
    },
  );

  await t.test("DELETE sets deletedAt and returns an empty 204", async (t) => {
    const calls = stubQueries(t, workspace, [[23]]);
    const response = await request("DELETE", `${path}/23`);
    assert.equal(response.status, 204);
    assert.equal(await response.text(), "");
    assertScopedUpdate(calls[1]);
    assert.match(calls[1].text, /set "deleted_at" = \$1 where/);
    assert.ok(Number.isFinite(Date.parse(calls[1].params[0])));
    assert.equal(calls.length, 2);
  });

  await t.test("legacy course routes are not mounted", async (t) => {
    const calls = stubQueries(t);
    const legacyRoutes = [
      ["GET", "/courses"],
      ["GET", "/courses/23"],
      ["POST", "/courses", input],
      ["PATCH", "/courses/23", input],
      ["DELETE", "/courses/23"],
    ];
    for (const args of legacyRoutes) {
      assert.equal((await request(...args)).status, 404);
    }
    assert.equal(calls.length, 0);
  });
});

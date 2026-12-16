import assert from "node:assert/strict";
import { test } from "node:test";

process.env.NODE_ENV = "test";
process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:1/packages_test";

const { db } = await import("../dist/db/index.js");
const { packages } = await import("../dist/db/schema.js");
const { createPackage } = await import("../dist/services/package.service.js");

test("createPackage only writes to a course in the given workspace", async (t) => {
  const course = { id: 23, workspaceId: 7 };
  const input = { title: "Chapter one", termId: 3, priceMinor: 500 };
  const row = { ...input, courseId: course.id };

  t.mock.method(db.$client, "query", async ({ text }, [id, workspaceId]) => {
    assert.match(text, /from "courses" where \("courses"\."id" = \$1 and "courses"\."workspace_id" = \$2\)/);
    const matches = id === course.id && workspaceId === course.workspaceId;
    return { rows: matches ? [[course.id]] : [] };
  });
  const values = t.mock.fn(() => ({ returning: async () => [row] }));
  const insert = t.mock.method(db, "insert", (table) => {
    assert.equal(table, packages);
    return { values };
  });

  assert.deepEqual(await createPackage(course.workspaceId, input, course.id), [row]);
  assert.deepEqual(values.mock.calls[0].arguments, [row]);

  for (const [workspaceId, courseId] of [[8, course.id], [course.workspaceId, 99]]) {
    await assert.rejects(createPackage(workspaceId, input, courseId), {
      code: "NOT_FOUND",
      status: 404,
    });
  }
  assert.equal(insert.mock.callCount(), 1);
});

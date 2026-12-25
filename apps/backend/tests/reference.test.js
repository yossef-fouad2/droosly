import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";

process.env.NODE_ENV = "test";
process.env.DATABASE_URL = "postgresql://test:test@127.0.0.1:1/reference_test";
process.env.JWT_SECRET = "reference-route-test-secret";

const { createApp } = await import("../dist/app.js");
const { db } = await import("../dist/db/index.js");
const { categories, gradeLevels, terms } = await import("../dist/db/schema.js");

function stubSelect(t, rows = []) {
  const query = {
    from: t.mock.fn(() => query),
    orderBy: t.mock.fn(async () => rows),
  };
  const select = t.mock.method(db, "select", () => query);
  return { select, ...query };
}

test("public reference endpoints", async (t) => {
  const server = createApp().listen(0, "127.0.0.1");
  t.after(async () => {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    await db.$client.end();
  });
  await once(server, "listening");

  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  await t.test("GET /categories returns public categories ordered by id", async (t) => {
    const rows = [
      { id: 1, nameEn: "Physics", nameAr: "الفيزياء", slug: "physics" },
    ];
    const query = stubSelect(t, rows);

    const response = await fetch(`${baseUrl}/categories`, {
      signal: AbortSignal.timeout(5000),
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), rows);
    assert.deepEqual(query.select.mock.calls[0].arguments[0], {
      id: categories.id,
      nameEn: categories.nameEn,
      nameAr: categories.nameAr,
      slug: categories.slug,
    });
    assert.equal(query.from.mock.calls[0].arguments[0], categories);
    assert.equal(query.orderBy.mock.callCount(), 1);
  });

  await t.test("GET /grade-levels returns public grade levels ordered by sort_order", async (t) => {
    const rows = [
      {
        id: 1,
        nameEn: "Grade 10",
        nameAr: "الصف الأول الثانوي",
        slug: "grade-10",
        order: 10,
      },
    ];
    const query = stubSelect(t, rows);

    const response = await fetch(`${baseUrl}/grade-levels`, {
      signal: AbortSignal.timeout(5000),
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), rows);
    assert.deepEqual(query.select.mock.calls[0].arguments[0], {
      id: gradeLevels.id,
      nameEn: gradeLevels.nameEn,
      nameAr: gradeLevels.nameAr,
      slug: gradeLevels.slug,
      order: gradeLevels.order,
    });
    assert.equal(query.from.mock.calls[0].arguments[0], gradeLevels);
    assert.equal(query.orderBy.mock.callCount(), 1);
  });

  await t.test("GET /terms returns public terms with dates ordered by sort_order", async (t) => {
    const rows = [
      {
        id: 1,
        nameEn: "First Term 2026/2027",
        nameAr: "الفصل الدراسي الأول 2026/2027",
        slug: "term-1-2026-2027",
        order: 1,
        startsAt: "2026-09-01T00:00:00.000Z",
        endsAt: "2027-02-01T00:00:00.000Z",
      },
    ];
    const query = stubSelect(t, rows);

    const response = await fetch(`${baseUrl}/terms`, {
      signal: AbortSignal.timeout(5000),
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), rows);
    assert.deepEqual(query.select.mock.calls[0].arguments[0], {
      id: terms.id,
      nameEn: terms.nameEn,
      nameAr: terms.nameAr,
      slug: terms.slug,
      order: terms.order,
      startsAt: terms.startsAt,
      endsAt: terms.endsAt,
    });
    assert.equal(query.from.mock.calls[0].arguments[0], terms);
    assert.equal(query.orderBy.mock.callCount(), 1);
  });
});

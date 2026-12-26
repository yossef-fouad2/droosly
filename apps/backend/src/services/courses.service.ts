import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import { courses, type NewCourse } from "../db/schema.js";
import { AppError } from "../lib/errors.js";
import type {
  CreateCourseInput,
  UpdateCourseInput,
} from "../validation/schemas.js";

// to avoid duplication of course columns
const courseColumns = {
  id: courses.id,
  title: courses.title,
  description: courses.description,
  gradeLevelId: courses.gradeLevelId,
  workspaceId: courses.workspaceId,
};

export type ListCoursesInput = {
  page: number;
  workspaceId: number;
  limit: number;
  gradeLevelId?: number | undefined;
};

export async function listCourses({
  workspaceId,
  page,
  limit,
  gradeLevelId,
}: ListCoursesInput) {
  const offset = (page - 1) * limit;

  const whereClause = and(
    eq(courses.workspaceId, workspaceId),
    isNull(courses.deletedAt),
    gradeLevelId ? eq(courses.gradeLevelId, gradeLevelId) : undefined,
  );

  const items = await db
    .select(courseColumns)
    .from(courses)
    .where(whereClause)
    .orderBy(desc(courses.id))
    .limit(limit)
    .offset(offset);

  const totalResult = await db
    .select({ count: sql<number>`count(*)` })
    .from(courses)
    .where(whereClause);

  const total = Number(totalResult[0]?.count ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));

  return {
    data: items,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  };
}

function activeCourse(id: number, workspaceId: number) {
  return and(
    eq(courses.id, id),
    eq(courses.workspaceId, workspaceId),
    isNull(courses.deletedAt),
  );
}

export async function createCourse(
  input: CreateCourseInput,
  workspaceId: number,
) {
  const newCourse: NewCourse = {
    title: input.title,
    description: input.description,
    gradeLevelId: input.gradeLevelId,
    workspaceId,
  };

  const [course] = await db.insert(courses).values(newCourse).returning();

  return course;
}

export async function updateCourse(
  id: number,
  workspaceId: number,
  input: UpdateCourseInput,
) {
  const [course] = await db
    .update(courses)
    .set(input)
    .where(activeCourse(id, workspaceId))
    .returning(courseColumns);

  if (!course) throw new AppError("NOT_FOUND", "Course not found");
  return course;
}

export async function deleteCourse(id: number, workspaceId: number) {
  const [course] = await db
    .update(courses)
    .set({ deletedAt: new Date() })
    .where(activeCourse(id, workspaceId))
    .returning({ id: courses.id });

  if (!course) throw new AppError("NOT_FOUND", "Course not found");
}

// start making create package

import { and, eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { courses, packages } from "../db/schema.js";
import { AppError } from "../lib/errors.js";
import type { CreatePackageInput } from "../validation/schemas.js";

//create the package like chapters or monthly package
export async function createPackage(
  workspaceId: number,
  packageDetail: CreatePackageInput,
  courseId: number,
) {
  const [course] = await db
    .select({ id: courses.id })
    .from(courses)
    .where(and(eq(courses.id, courseId), eq(courses.workspaceId, workspaceId)));

  if (!course) throw new AppError("NOT_FOUND", "Course not found");

  const newPackage = await db
    .insert(packages)
    .values({ ...packageDetail, courseId: course.id })
    .returning();

  return newPackage;
}

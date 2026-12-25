import { db } from "../db/index.js";
import { courses, packages, workspaces } from "../db/schema.js";
import { and, asc, DrizzleQueryError, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { AppError } from "../lib/errors.js";
import {
  updateWorkspaceSchema,
  type CreateWorkspaceInput,
  type UpdateWorkspaceInput,
} from "../validation/schemas.js";

const workspaceColumns = {
  id: workspaces.id,
  nameAr: workspaces.nameAr,
  nameEn: workspaces.nameEn,
  categoryId: workspaces.categoryId,
  slug: workspaces.slug,
  bio: workspaces.bio,
  contactPhone: workspaces.contactPhone,
  avatarUrl: workspaces.avatarUrl,
};

const publicWorkspaceColumns = {
  slug: workspaces.slug,
  nameAr: workspaces.nameAr,
  nameEn: workspaces.nameEn,
  categoryId: workspaces.categoryId,
  bio: workspaces.bio,
  contactPhone: workspaces.contactPhone,
  avatarUrl: workspaces.avatarUrl,
};

function uniqueViolation(error: unknown): { constraint?: string } | undefined {
  const cause = error instanceof DrizzleQueryError ? error.cause : error;
  if (
    typeof cause === "object" &&
    cause !== null &&
    "code" in cause &&
    cause.code === "23505"
  ) {
    return cause as { constraint?: string };
  }
  return undefined;
}

export async function createWorkSpace(
  userId: number,
  input: CreateWorkspaceInput,
) {
  try {
    const [workspace] = await db
      .insert(workspaces)
      .values({ ...input, ownerId: userId })
      .onConflictDoNothing({ target: workspaces.slug })
      .returning(workspaceColumns);

    if (!workspace) {
      throw new AppError("CONFLICT", "Workspace slug is already in use");
    }

    return workspace;
  } catch (error) {
    if (error instanceof AppError) throw error;

    const violation = uniqueViolation(error);
    if (violation?.constraint === "workspaces_owner_id_unique") {
      throw new AppError("CONFLICT", "You already own a workspace");
    }
    if (violation?.constraint === "workspaces_slug_unique") {
      throw new AppError("CONFLICT", "Workspace slug is already in use");
    }

    throw error;
  }
}

export async function updateWorkSpace(
  slug: string,
  userId: number,
  input: UpdateWorkspaceInput,
) {
  const result = updateWorkspaceSchema.safeParse(input);
  if (!result.success) {
    throw new AppError(
      "VALIDATION_FAILED",
      result.error.issues[0]?.message ?? "Invalid workspace update",
    );
  }

  try {
    const [workspace] = await db
      .update(workspaces)
      .set(result.data)
      .where(and(eq(workspaces.slug, slug), eq(workspaces.ownerId, userId)))
      .returning(workspaceColumns);

    if (!workspace) {
      throw new AppError("NOT_FOUND", "Workspace not found");
    }

    return workspace;
  } catch (error) {
    const cause = error instanceof DrizzleQueryError ? error.cause : error;
    if (
      typeof cause === "object" &&
      cause !== null &&
      "code" in cause &&
      cause.code === "23505" &&
      "constraint" in cause &&
      cause.constraint === "workspaces_slug_unique"
    ) {
      throw new AppError("CONFLICT", "Workspace slug is already in use");
    }

    throw error;
  }
}
// returns the workspace for a given userId, if it exists
export async function getWorkspaceByOwner(userId: number) {
  const [workspace] = await db
    .select({ id: workspaces.id, ownerId: workspaces.ownerId })
    .from(workspaces)
    .where(eq(workspaces.ownerId, userId))
    .limit(1);

  return workspace;
}
// returns all workspaces owned by a user
export async function getWorkspacesByOwner(userId: number) {
  const rows = await db
    .select(workspaceColumns)
    .from(workspaces)
    .where(eq(workspaces.ownerId, userId));
  return rows;
}
// return the workspace by the slug for the search
export async function getWorkspaceBySlug(slug: string) {
  const [workspace] = await db
    .select({ id: workspaces.id, ownerId: workspaces.ownerId })
    .from(workspaces)
    .where(eq(workspaces.slug, slug))
    .limit(1);

  return workspace;
}

// public storefront: branding + active courses + published packages only
export async function getPublicWorkspaceBySlug(slug: string) {
  const [row] = await db
    .select({ id: workspaces.id, ...publicWorkspaceColumns })
    .from(workspaces)
    .where(eq(workspaces.slug, slug))
    .limit(1);

  if (!row) {
    throw new AppError("NOT_FOUND", "Workspace not found");
  }

  const { id: workspaceId, ...workspace } = row;

  const workspaceCourses = await db
    .select({
      id: courses.id,
      title: courses.title,
      description: courses.description,
      gradeLevelId: courses.gradeLevelId,
    })
    .from(courses)
    .where(and(eq(courses.workspaceId, workspaceId), isNull(courses.deletedAt)))
    .orderBy(asc(courses.id));

  const courseIds = workspaceCourses.map((course) => course.id);
  const publishedPackages =
    courseIds.length === 0
      ? []
      : await db
          .select({
            id: packages.id,
            courseId: packages.courseId,
            termId: packages.termId,
            title: packages.title,
            orderIndex: packages.orderIndex,
            priceMinor: packages.priceMinor,
            accessDurationDays: packages.accessDurationDays,
            publishedAt: packages.publishedAt,
          })
          .from(packages)
          .where(
            and(
              inArray(packages.courseId, courseIds),
              isNotNull(packages.publishedAt),
              isNull(packages.archivedAt),
            ),
          )
          .orderBy(asc(packages.orderIndex));

  return {
    ...workspace,
    courses: workspaceCourses,
    packages: publishedPackages,
  };
}

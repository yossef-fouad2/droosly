import { db } from "../db/index.js";
import { workspaces } from "../db/schema.js";
import { and, DrizzleQueryError, eq } from "drizzle-orm";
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
};

export async function createWorkSpace(
  userId: number,
  input: CreateWorkspaceInput,
) {
  const [workspace] = await db
    .insert(workspaces)
    .values({ ...input, ownerId: userId })
    .onConflictDoNothing({ target: workspaces.slug })
    .returning(workspaceColumns);

  if (!workspace) {
    throw new AppError("CONFLICT", "Workspace slug is already in use");
  }

  return workspace;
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

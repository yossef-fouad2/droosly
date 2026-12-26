import { AppError } from "../lib/errors.js";
import { getWorkspaceBySlug } from "../services/workspaces.service.js";
import type { NextFunction, Request, Response } from "express";

export async function workspaceAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  if (req.userId === undefined)
    return next(new AppError("UNAUTHENTICATED", "missing user id"));

  const { slug } = req.validated!.params as { slug: string };
  const workspace = await getWorkspaceBySlug(slug);
  if (!workspace || workspace.ownerId !== req.userId)
    return next(new AppError("NOT_FOUND", "Workspace not found"));
  req.workspaceId = workspace.id;
  next();
}

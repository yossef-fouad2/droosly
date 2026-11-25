import { Router } from "express";
import { AppError } from "../lib/errors.js";
import requireAuth from "../middleware/requireAuth.js";
import { validate } from "../middleware/validate.js";
import { createWorkSpace } from "../services/workspaces.service.js";
import {
  createWorkspaceSchema,
  type CreateWorkspaceInput,
} from "../validation/schemas.js";

const workspacesRouter = Router();
export default workspacesRouter;

workspacesRouter.post(
  "/",
  requireAuth,
  validate(createWorkspaceSchema, "body"),
  async (req, res) => {
    const userId = req.userId;
    if (
      typeof userId !== "number" ||
      !Number.isSafeInteger(userId) ||
      userId <= 0
    ) {
      throw new AppError("UNAUTHENTICATED", "Missing or invalid user id");
    }

    const input = req.validated!.body as CreateWorkspaceInput;
    const workspace = await createWorkSpace(userId, input);
    return res.status(201).json(workspace);
  },
);

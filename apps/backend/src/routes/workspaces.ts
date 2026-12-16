import { Router } from "express";
import { validate } from "../middleware/validate.js";
import {
  createWorkSpace,
  updateWorkSpace,
} from "../services/workspaces.service.js";
import {
  createWorkspaceSchema,
  updateWorkspaceSchema,
  type CreateWorkspaceInput,
  type UpdateWorkspaceInput,
} from "../validation/schemas.js";

const workspacesRouter = Router();
export default workspacesRouter;

// Create a new workspace
workspacesRouter.post(
  "/",
  validate(createWorkspaceSchema, "body"),
  async (req, res) => {
    const userId = req.userId!;
    const input = req.validated!.body as CreateWorkspaceInput;

    const workspace = await createWorkSpace(userId, input);
    return res.status(201).json(workspace);
  },
);

// edit workspace
workspacesRouter.patch(
  "/:slug",
  validate(createWorkspaceSchema.pick({ slug: true }), "params"),
  validate(updateWorkspaceSchema, "body"),
  async (req, res) => {
    const { slug } = req.validated!.params as { slug: string };
    const userId = req.userId!;
    const input = req.validated!.body as UpdateWorkspaceInput;

    const workspace = await updateWorkSpace(slug, userId, input);
    return res.status(200).json(workspace);
  },
);

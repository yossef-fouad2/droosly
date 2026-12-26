import { Router } from "express";
import { validate } from "../middleware/validate.js";
import requireAuth from "../middleware/requireAuth.js";
import {
  createWorkSpace,
  getPublicWorkspaceBySlug,
  updateWorkSpace,
} from "../services/workspaces.service.js";
import {
  createWorkspaceSchema,
  updateWorkspaceSchema,
  workspaceSlugParamsSchema,
  type CreateWorkspaceInput,
  type UpdateWorkspaceInput,
} from "../validation/schemas.js";
import workspaceCoursesRouter from "./workspace-courses.js";

const workspacesRouter = Router();
export default workspacesRouter;

workspacesRouter.use("/:slug/courses", workspaceCoursesRouter);

// public teacher storefront
workspacesRouter.get(
  "/:slug",
  validate(workspaceSlugParamsSchema, "params"),
  async (req, res) => {
    const { slug } = req.validated!.params as { slug: string };
    const workspace = await getPublicWorkspaceBySlug(slug);
    return res.status(200).json(workspace);
  },
);

// Create a new workspace
workspacesRouter.post(
  "/",
  requireAuth,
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
  requireAuth,
  validate(workspaceSlugParamsSchema, "params"),
  validate(updateWorkspaceSchema, "body"),
  async (req, res) => {
    const { slug } = req.validated!.params as { slug: string };
    const userId = req.userId!;
    const input = req.validated!.body as UpdateWorkspaceInput;

    const workspace = await updateWorkSpace(slug, userId, input);
    return res.status(200).json(workspace);
  },
);

import { Router } from "express";
import { AppError } from "../lib/errors.js";
import requireAuth from "../middleware/requireAuth.js";
import { validate } from "../middleware/validate.js";
import { workspaceAuth } from "../middleware/workspaceAuth.js";
import {
  createCourse,
  deleteCourse,
  listCourses,
  updateCourse,
} from "../services/courses.service.js";
import { getWorkspaceBySlug } from "../services/workspaces.service.js";
import {
  createCourseSchema,
  listCoursesQuerySchema,
  updateCourseSchema,
  workspaceCourseParamsSchema,
  workspaceSlugParamsSchema,
  type CourseParamsInput,
  type CreateCourseInput,
  type ListCoursesQueryInput,
  type UpdateCourseInput,
} from "../validation/schemas.js";

const workspaceCoursesRouter = Router({ mergeParams: true });
export default workspaceCoursesRouter;

workspaceCoursesRouter.get(
  "/",
  validate(workspaceSlugParamsSchema, "params"),
  validate(listCoursesQuerySchema, "query"),
  async (req, res) => {
    const { slug } = req.validated!.params as { slug: string };
    const workspace = await getWorkspaceBySlug(slug);
    if (!workspace) throw new AppError("NOT_FOUND", "Workspace not found");

    const query = req.validated!.query as ListCoursesQueryInput;
    const result = await listCourses({ ...query, workspaceId: workspace.id });
    return res.status(200).json(result);
  },
);

workspaceCoursesRouter.post(
  "/",
  requireAuth,
  validate(workspaceSlugParamsSchema, "params"),
  workspaceAuth,
  validate(createCourseSchema, "body"),
  async (req, res) => {
    const input = req.validated!.body as CreateCourseInput;
    const course = await createCourse(input, req.workspaceId!);
    return res.status(201).json(course);
  },
);

workspaceCoursesRouter.patch(
  "/:courseId",
  requireAuth,
  validate(workspaceCourseParamsSchema, "params"),
  workspaceAuth,
  validate(updateCourseSchema, "body"),
  async (req, res) => {
    const { courseId } = req.validated!.params as CourseParamsInput;
    const input = req.validated!.body as UpdateCourseInput;
    const course = await updateCourse(courseId, req.workspaceId!, input);
    return res.status(200).json(course);
  },
);

workspaceCoursesRouter.delete(
  "/:courseId",
  requireAuth,
  validate(workspaceCourseParamsSchema, "params"),
  workspaceAuth,
  async (req, res) => {
    const { courseId } = req.validated!.params as CourseParamsInput;
    await deleteCourse(courseId, req.workspaceId!);
    return res.status(204).send();
  },
);

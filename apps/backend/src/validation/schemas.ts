import { z } from "zod";
import type { gradeLevels } from "../db/schema.js";

// --- Auth ---
export const signupSchema = z.object({
  email: z.email("A valid email is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  name: z.string().min(1, "Name is required"),
});

export const loginSchema = z.object({
  email: z.email("A valid email is required"),
  password: z.string().min(1, "Password is required"),
});

// --- Workspaces ---
export const createWorkspaceSchema = z.object({
  nameAr: z.string().trim().min(1, "Arabic name is required").max(200),
  nameEn: z.string().trim().min(1, "English name is required").max(200),
  categoryId: z.coerce.number().int().positive("A subject is required"),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Slug is required")
    .max(63)
    .regex(
      /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/,
      "Use letters, numbers, and hyphens; start and end with a letter or number",
    )
    .refine(
      (slug) => !["www", "api", "app", "admin"].includes(slug),
      "This workspace slug is reserved",
    ),
  bio: z.string().trim().max(1000).optional().nullable(),
  contactPhone: z.string().trim().max(30).optional().nullable(),
  avatarUrl: z.url("A valid avatar URL is required").optional().nullable(),
});

export const workspaceSlugParamsSchema = createWorkspaceSchema.pick({
  slug: true,
});

export const updateWorkspaceSchema = createWorkspaceSchema
  .omit({ categoryId: true })
  .partial()
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: "At least one field is required",
  });

// --- Courses ---
export const listCoursesQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  gradeLevelId: z.coerce.number().int().positive().optional(),
});

export const createCourseSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  description: z.string().trim().min(1, "Description is required"),
  gradeLevelId: z.coerce.number().int().positive(),
  // price intentionally omitted — packages own priceMinor
});

export const courseParamsSchema = z.object({
  courseId: z.coerce.number().int().positive(),
});

export const packageParamsSchema = courseParamsSchema.extend({
  packageId: z.coerce.number().int().positive(),
});

export const lessonParamsSchema = packageParamsSchema.extend({
  lessonId: z.coerce.number().int().positive(),
});

export const workspaceCourseParamsSchema = workspaceSlugParamsSchema.extend(
  courseParamsSchema.shape,
);

export const updateCourseSchema = createCourseSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });

// --- Packages ---
export const createPackageSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(200),
  termId: z.coerce.number().int().positive(),
  priceMinor: z.coerce.number().int().positive("Price must be greater than 0"),
  orderIndex: z.coerce.number().int().positive().optional(),
});

export const updatePackageSchema = z
  .object({
    title: z.string().trim().min(1, "Title is required").max(200),
    priceMinor: z.coerce
      .number()
      .int()
      .positive("Price must be greater than 0"),
    orderIndex: z.coerce.number().int().positive(),
  })
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required",
  });

// --- Inferred TypeScript types ---
export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;
export type CreateCourseInput = z.infer<typeof createCourseSchema>;
export type UpdateCourseInput = z.infer<typeof updateCourseSchema>;
export type ListCoursesQueryInput = z.infer<typeof listCoursesQuerySchema>;
export type CourseParamsInput = z.infer<typeof workspaceCourseParamsSchema>;
export type PackageParamsInput = z.infer<typeof packageParamsSchema>;
export type LessonParamsInput = z.infer<typeof lessonParamsSchema>;
export type CreatePackageInput = z.infer<typeof createPackageSchema>;
export type UpdatePackageInput = z.infer<typeof updatePackageSchema>;

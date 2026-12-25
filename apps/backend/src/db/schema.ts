import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  integer,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  nameEn: text("name_en").notNull(),
  nameAr: text("name_ar").notNull(),
  slug: text("slug").notNull().unique(),
});

export const gradeLevels = pgTable("grade_levels", {
  id: serial("id").primaryKey(),
  nameEn: text("name_en").notNull(),
  nameAr: text("name_ar").notNull(),
  slug: text("slug").notNull().unique(),
  order: integer("sort_order").notNull(),
});

export const workspaces = pgTable("workspaces", {
  id: serial("id").primaryKey(),
  ownerId: integer("owner_id")
    .references(() => users.id)
    .notNull()
    .unique(),
  nameEn: text("name_en").notNull(),
  nameAr: text("name_ar").notNull(),
  categoryId: integer("category_id")
    .references(() => categories.id)
    .notNull(),
  slug: text("slug").notNull().unique(),
  bio: text("bio"),
  contactPhone: text("contact_phone"),
  avatarUrl: text("avatar_url"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const courses = pgTable("courses", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  gradeLevelId: integer("grade_level_id")
    .references(() => gradeLevels.id)
    .notNull(),
  workspaceId: integer("workspace_id")
    .references(() => workspaces.id)
    .notNull(),
  deletedAt: timestamp("deleted_at"),
});

export const packages = pgTable(
  "packages",
  {
    id: serial("id").primaryKey(),
    courseId: integer("course_id")
      .references(() => courses.id)
      .notNull(),
    termId: integer("term_id")
      .references(() => terms.id)
      .notNull(),
    title: text("title").notNull(),
    orderIndex: integer("order_index"),
    priceMinor: integer("price_minor").notNull(),
    accessDurationDays: integer("access_duration_days"),
    joinCode: text("join_code").unique(),
    publishedAt: timestamp("published_at"),
    archivedAt: timestamp("archived_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    unique("packagesCourseTermOrderUnique").on(
      table.courseId,
      table.termId,
      table.orderIndex,
    ),
    check("packagesPriceMinorNonNegative", sql`price_minor >= 0`),
    check(
      "packagesAccessDurationDaysPositive",
      sql`access_duration_days IS NULL OR access_duration_days > 0`,
    ),
  ],
);

export const terms = pgTable("terms", {
  id: serial().primaryKey(),
  nameEn: text("name_en").notNull(),
  nameAr: text("name_ar").notNull(),
  slug: text("slug").notNull().unique(),
  order: integer("sort_order").notNull(),
  startsAt: timestamp("starts_at", {
    withTimezone: true,
    mode: "date",
  }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true, mode: "date" }).notNull(),
});

export const lessons = pgTable(
  "lessons",
  {
    id: serial("id").primaryKey(),
    packageId: integer("package_id")
      .references(() => packages.id)
      .notNull(),
    title: text("title").notNull(),
    duration: integer("duration").notNull().default(0),
    videoId: integer("video_id").references(() => videos.id),
    orderIndex: integer("order_index").notNull(),
  },
  (table) => [
    unique("lessonsPackageOrderUnique").on(table.packageId, table.orderIndex),
  ],
);

export const videos = pgTable("videos", {
  id: serial("id").primaryKey(),
  storageKey: text("storage_key").notNull().unique(),
  duration: integer("duration").notNull(),
  status: text("status").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const enrollments = pgTable(
  "enrollments",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    userId: integer("user_id")
      .references(() => users.id)
      .notNull(),
    workspaceId: integer("workspace_id")
      .references(() => workspaces.id)
      .notNull(),
    packageId: integer("package_id")
      .references(() => packages.id)
      .notNull(),
    source: text("source")
      .$type<"payment" | "teacher_grant" | "join_code">()
      .notNull(),
    enrolledAt: timestamp("enrolled_at").defaultNow().notNull(),
    validFrom: timestamp("valid_from").notNull(),
    validUntil: timestamp("valid_until").notNull(),
    status: text("status").notNull(),
  },
  (table) => [
    unique("userPackageUnique").on(table.userId, table.packageId),
    check(
      "enrollmentsSourceValid",
      sql`source IN ('payment', 'teacher_grant', 'join_code')`,
    ),
  ],
);

export const watchProgress = pgTable(
  "watch_progress",
  {
    userId: integer("user_id")
      .references(() => users.id)
      .notNull(),
    lessonId: integer("lesson_id")
      .references(() => lessons.id)
      .notNull(),
    positionSeconds: integer("position_seconds").notNull().default(0),
    completed: boolean("completed").notNull().default(false),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.lessonId] })],
);

export const devices = pgTable(
  "devices",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .references(() => users.id)
      .notNull(),
    deviceId: text("device_id").notNull(),
    deviceType: text("device_type").notNull(),
    lastUsedAt: timestamp("last_used_at").defaultNow().notNull(),
  },
  (table) => [unique("user_device_unique").on(table.userId, table.deviceId)],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Workspace = typeof workspaces.$inferSelect;
export type NewWorkspace = typeof workspaces.$inferInsert;
export type Course = typeof courses.$inferSelect;
export type NewCourse = typeof courses.$inferInsert;
export type Lesson = typeof lessons.$inferSelect;
export type NewLesson = typeof lessons.$inferInsert;
export type Video = typeof videos.$inferSelect;
export type NewVideo = typeof videos.$inferInsert;
export type Enrollment = typeof enrollments.$inferSelect;
export type NewEnrollment = typeof enrollments.$inferInsert;
export type WatchProgress = typeof watchProgress.$inferSelect;
export type NewWatchProgress = typeof watchProgress.$inferInsert;
export type Device = typeof devices.$inferSelect;
export type NewDevice = typeof devices.$inferInsert;
export type GradeLevel = typeof gradeLevels.$inferSelect;
export type NewGradeLevel = typeof gradeLevels.$inferInsert;
export type Term = typeof terms.$inferSelect;
export type NewTerm = typeof terms.$inferInsert;
export type Package = typeof packages.$inferSelect;
export type NewPackage = typeof packages.$inferInsert;

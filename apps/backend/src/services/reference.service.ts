import { asc } from "drizzle-orm";
import { db } from "../db/index.js";
import { categories, gradeLevels, terms } from "../db/schema.js";

export async function listCategories() {
  return db
    .select({
      id: categories.id,
      nameEn: categories.nameEn,
      nameAr: categories.nameAr,
      slug: categories.slug,
    })
    .from(categories)
    .orderBy(asc(categories.id));
}

export async function listGradeLevels() {
  return db
    .select({
      id: gradeLevels.id,
      nameEn: gradeLevels.nameEn,
      nameAr: gradeLevels.nameAr,
      slug: gradeLevels.slug,
      order: gradeLevels.order,
    })
    .from(gradeLevels)
    .orderBy(asc(gradeLevels.order));
}

export async function listTerms() {
  return db
    .select({
      id: terms.id,
      nameEn: terms.nameEn,
      nameAr: terms.nameAr,
      slug: terms.slug,
      order: terms.order,
      startsAt: terms.startsAt,
      endsAt: terms.endsAt,
    })
    .from(terms)
    .orderBy(asc(terms.order));
}

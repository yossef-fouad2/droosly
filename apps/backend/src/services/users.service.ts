import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { users } from "../db/schema.js";
import { AppError } from "../lib/errors.js";

// the only user fields that may ever be returned — passwordHash is never selected
const safeUserColumns = {
  id: users.id,
  name: users.name,
  email: users.email,
  createdAt: users.createdAt,
};

// returns the safe profile for a given userId, or UNAUTHENTICATED if the account is gone
export async function getUserById(userId: number) {
  const [user] = await db
    .select(safeUserColumns)
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user) {
    throw new AppError("UNAUTHENTICATED", "User no longer exists");
  }

  return user;
}

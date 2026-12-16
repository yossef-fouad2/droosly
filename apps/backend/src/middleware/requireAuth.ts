import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { AppError } from "../lib/errors.js";

declare global {
  namespace Express {
    interface Request {
      userId?: number;
      workspaceId?: number;
    }
  }
}

const requireAuth = (req: Request, _res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next(
      new AppError(
        "UNAUTHENTICATED",
        "Missing or malformed Authorization header",
      ),
    );
  }
  let payload;
  try {
    payload = jwt.verify(authHeader.slice(7), process.env.JWT_SECRET!);
  } catch {
    return next(new AppError("UNAUTHENTICATED", "Invalid or expired token"));
  }

  const userId: unknown = typeof payload === "string" ? undefined : payload.id;
  if (typeof userId !== "number" || !Number.isSafeInteger(userId) || userId <= 0) {
    return next(new AppError("UNAUTHENTICATED", "Missing or invalid user id"));
  }

  req.userId = userId;
  return next();
};

export default requireAuth;

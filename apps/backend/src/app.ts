import express from "express";
import cors from "cors";
import requireAuth from "./middleware/requireAuth.js";
import authRouter from "./routes/auth.js";
import userRouter from "./routes/users.js";
import coursesRouter from "./routes/courses.js";
import { errorHandler } from "./middleware/errorHandler.js";
import referenceRouter from "./routes/reference.js";
import workspacesRouter from "./routes/workspaces.js";

export function createApp() {
  const app = express();
  // app.use(requestLogger);
  const allowedOrigins = (process.env.CORS_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(cors({ origin: allowedOrigins }));

  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // my features
  app.use("/auth", authRouter);
  app.use("/users", requireAuth, userRouter);
  app.use(referenceRouter);
  app.use("/courses", coursesRouter);
  app.use("/spaces", workspacesRouter);
  app.get("/", (req, res) => {
    res.send("Welcome to the system!");
  });

  // Error handler must be defined last
  app.use(errorHandler);

  return app;
}

import { Router } from "express";
import { getUserById } from "../services/users.service.js";
import { getWorkspacesByOwner } from "../services/workspaces.service.js";

const userRouter = Router();
export default userRouter;

userRouter.get("/me", async (req, res) => {
  const userId = req.userId!;
  const user = await getUserById(userId);
  return res.status(200).json(user);
});

userRouter.get("/me/spaces", async (req, res) => {
  const userId = req.userId!;
  const spaces = await getWorkspacesByOwner(userId);
  return res.status(200).json(spaces);
});
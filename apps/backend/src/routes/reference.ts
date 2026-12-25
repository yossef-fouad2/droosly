import { Router } from "express";
import {
  listCategories,
  listGradeLevels,
  listTerms,
} from "../services/reference.service.js";

const referenceRouter = Router();

referenceRouter.get("/categories", async (_req, res) => {
  const rows = await listCategories();
  return res.status(200).json(rows);
});

referenceRouter.get("/grade-levels", async (_req, res) => {
  const rows = await listGradeLevels();
  return res.status(200).json(rows);
});

referenceRouter.get("/terms", async (_req, res) => {
  const rows = await listTerms();
  return res.status(200).json(rows);
});

export default referenceRouter;

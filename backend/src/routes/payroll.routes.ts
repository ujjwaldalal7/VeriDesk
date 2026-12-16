import { Router } from "express";

import {
  createRun,
  deleteRun,
  exportRun,
  finalizeRun,
  getRun,
  listRuns,
  updateItem
} from "../controllers/payroll.controller.js";
import { authenticate } from "../middlewares/auth.js";
import { authorize } from "../middlewares/authorize.js";

const router = Router();

router.use(authenticate, authorize("SUPER_ADMIN", "HR_ADMIN"));

router.get("/runs", listRuns);
router.post("/runs", createRun);
router.get("/runs/:id", getRun);
router.delete("/runs/:id", deleteRun);
router.patch("/runs/:id/items/:itemId", updateItem);
router.post("/runs/:id/finalize", finalizeRun);
router.get("/runs/:id/export", exportRun);

export default router;

import { Router } from "express";

import {
  approvalCounts,
  cancel,
  decide,
  getPolicies,
  listApprovals,
  updatePolicy
} from "../controllers/approval.controller.js";
import { authenticate } from "../middlewares/auth.js";
import { authorize } from "../middlewares/authorize.js";

const router = Router();

router.use(authenticate);

router.get("/", listApprovals);
router.get("/counts", approvalCounts);
router.get("/policies", authorize("SUPER_ADMIN", "HR_ADMIN"), getPolicies);
router.put("/policies/:type", authorize("SUPER_ADMIN", "HR_ADMIN"), updatePolicy);
router.post("/:id/decision", authorize("SUPER_ADMIN", "HR_ADMIN", "MANAGER"), decide);
router.post("/:id/cancel", cancel);

export default router;

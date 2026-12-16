import { Router } from "express";

import { analyticsOverview } from "../controllers/analytics.controller.js";
import { orgChart } from "../controllers/org.controller.js";
import { authenticate } from "../middlewares/auth.js";
import { authorize } from "../middlewares/authorize.js";

const router = Router();

router.use(authenticate);

router.get("/org/chart", orgChart);
router.get(
  "/analytics/overview",
  authorize("SUPER_ADMIN", "HR_ADMIN", "MANAGER"),
  analyticsOverview
);

export default router;

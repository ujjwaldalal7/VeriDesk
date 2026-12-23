import { Router } from "express";
import {
  completeOnboarding,
  createInvite,
  validateInvite
} from "../controllers/onboarding.controller.js";
import { authenticate } from "../middlewares/auth.js";
import { authorize } from "../middlewares/authorize.js";
import { publicLinkLimiter } from "../middlewares/rateLimit.js";

const router = Router();

router.post("/validate/:token", publicLinkLimiter, validateInvite);
router.post("/complete/:token", publicLinkLimiter, completeOnboarding);

router.post(
  "/invite",
  authenticate,
  authorize("SUPER_ADMIN", "HR_ADMIN"),
  createInvite
);

export default router;

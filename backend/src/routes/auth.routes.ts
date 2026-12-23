import { Router } from "express";
import {
  login,
  me,
  registerTenant
} from "../controllers/auth.controller.js";
import { authenticate } from "../middlewares/auth.js";
import { loginLimiter, registerLimiter } from "../middlewares/rateLimit.js";

const router = Router();

router.post("/register-tenant", registerLimiter, registerTenant);
router.post("/login", loginLimiter, login);
router.get("/me", authenticate, me);

export default router;

import { Router } from "express";

import {
  verifyDocument
} from "../controllers/verification.controller.js";
import { publicLinkLimiter } from "../middlewares/rateLimit.js";

const router = Router();

router.get(
  "/:hash",
  publicLinkLimiter,
  verifyDocument
);

export default router;
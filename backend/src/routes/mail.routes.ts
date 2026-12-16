import { Router } from "express";

import { getMail, listMail } from "../controllers/mail.controller.js";
import { authenticate } from "../middlewares/auth.js";
import { authorize } from "../middlewares/authorize.js";

const router = Router();

router.use(authenticate, authorize("SUPER_ADMIN", "HR_ADMIN"));
router.get("/", listMail);
router.get("/:id", getMail);

export default router;

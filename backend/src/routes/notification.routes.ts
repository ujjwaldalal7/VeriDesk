import { Router } from "express";

import {
  listNotifications,
  markAllRead,
  markRead
} from "../controllers/notification.controller.js";
import { authenticate } from "../middlewares/auth.js";

const router = Router();

router.use(authenticate);
router.get("/", listNotifications);
router.post("/read-all", markAllRead);
router.post("/:id/read", markRead);

export default router;

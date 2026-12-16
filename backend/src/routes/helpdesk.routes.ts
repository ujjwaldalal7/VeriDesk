import { Router } from "express";

import {
  addComment,
  createTicket,
  getTicket,
  listAssignees,
  listTickets,
  ticketStats,
  updateTicket
} from "../controllers/helpdesk.controller.js";
import { authenticate } from "../middlewares/auth.js";
import { authorize } from "../middlewares/authorize.js";

const router = Router();

router.use(authenticate);

router.get("/stats", authorize("SUPER_ADMIN", "HR_ADMIN"), ticketStats);
router.get("/assignees", authorize("SUPER_ADMIN", "HR_ADMIN"), listAssignees);
router.get("/tickets", listTickets);
router.post("/tickets", createTicket);
router.get("/tickets/:id", getTicket);
router.patch("/tickets/:id", updateTicket);
router.post("/tickets/:id/comments", addComment);

export default router;

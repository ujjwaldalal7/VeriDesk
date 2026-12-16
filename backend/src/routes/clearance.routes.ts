import { Router } from "express";
import {
  clearanceQueue,
  getClearanceApprovers,
  getClearanceStatus,
  getEmployeeClearances,
  setClearanceApprovers,
  submitResignation,
  updateClearance
} from "../controllers/clearance.controller.js";
import { authenticate } from "../middlewares/auth.js";
import { authorize } from "../middlewares/authorize.js";

const router = Router();

router.use(authenticate);

// Clearance tasks the signed-in user can decide (HR, or a designated approver).
router.get("/queue", clearanceQueue);

router.get(
  "/approvers",
  authorize("SUPER_ADMIN", "HR_ADMIN"),
  getClearanceApprovers
);

router.put(
  "/approvers/:department",
  authorize("SUPER_ADMIN", "HR_ADMIN"),
  setClearanceApprovers
);

router.post(
  "/employees/:employeeId/resignation",
  authorize("SUPER_ADMIN", "HR_ADMIN"),
  submitResignation
);

// Access is checked in the controller: admins, the employee, their
// manager and designated approvers.
router.get("/employees/:employeeId", getEmployeeClearances);

router.get("/employees/:employeeId/status", getClearanceStatus);

// Department sign-off is checked in the controller (designated approver,
// HR when none is set, or super admin).
router.patch("/employees/:employeeId/:department", updateClearance);

export default router;

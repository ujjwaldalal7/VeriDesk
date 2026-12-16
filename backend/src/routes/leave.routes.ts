import { Router } from "express";

import {
  applyLeave,
  createHoliday,
  createLeaveType,
  deleteHoliday,
  employeeBalances,
  leaveCalendar,
  listHolidays,
  listLeaveRequests,
  listLeaveTypes,
  loadHolidayPreset,
  myBalances,
  previewLeave,
  updateLeaveType
} from "../controllers/leave.controller.js";
import { authenticate } from "../middlewares/auth.js";
import { authorize } from "../middlewares/authorize.js";

const router = Router();

router.use(authenticate);

router.get("/types", listLeaveTypes);
router.post("/types", authorize("SUPER_ADMIN", "HR_ADMIN"), createLeaveType);
router.patch("/types/:id", authorize("SUPER_ADMIN", "HR_ADMIN"), updateLeaveType);

router.get("/balances/me", myBalances);
router.get(
  "/balances/employee/:employeeId",
  authorize("SUPER_ADMIN", "HR_ADMIN", "MANAGER", "EMPLOYEE"),
  employeeBalances
);

router.post("/preview", previewLeave);
router.post("/requests", applyLeave);
router.get("/requests", listLeaveRequests);

router.get("/calendar", leaveCalendar);

router.get("/holidays", listHolidays);
router.post("/holidays", authorize("SUPER_ADMIN", "HR_ADMIN"), createHoliday);
router.post("/holidays/preset", authorize("SUPER_ADMIN", "HR_ADMIN"), loadHolidayPreset);
router.delete("/holidays/:id", authorize("SUPER_ADMIN", "HR_ADMIN"), deleteHoliday);

export default router;

import { Router } from "express";

import {
  checkIn,
  checkOut,
  employeeAttendance,
  listRegularizations,
  monthlyReport,
  myAttendance,
  requestRegularization,
  teamBoard
} from "../controllers/attendance.controller.js";
import { authenticate } from "../middlewares/auth.js";
import { authorize } from "../middlewares/authorize.js";

const router = Router();

router.use(authenticate);

router.post("/check-in", checkIn);
router.post("/check-out", checkOut);
router.get("/me", myAttendance);

router.post("/regularizations", requestRegularization);
router.get("/regularizations", listRegularizations);

router.get("/team", authorize("SUPER_ADMIN", "HR_ADMIN", "MANAGER"), teamBoard);
router.get("/report", authorize("SUPER_ADMIN", "HR_ADMIN", "MANAGER"), monthlyReport);
router.get(
  "/employee/:employeeId",
  authorize("SUPER_ADMIN", "HR_ADMIN", "MANAGER", "EMPLOYEE"),
  employeeAttendance
);

export default router;

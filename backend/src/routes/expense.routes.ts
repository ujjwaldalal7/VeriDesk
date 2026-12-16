import { Router } from "express";

import {
  createExpense,
  listExpenses,
  payExpense,
  uploadReceipt
} from "../controllers/expense.controller.js";
import { authenticate } from "../middlewares/auth.js";
import { authorize } from "../middlewares/authorize.js";
import { uploadImage } from "../middlewares/upload.js";

const router = Router();

router.use(authenticate);

router.get("/", listExpenses);
router.post("/", createExpense);
router.post("/:id/receipt", uploadImage.single("file"), uploadReceipt);
router.post("/:id/pay", authorize("SUPER_ADMIN", "HR_ADMIN"), payExpense);

export default router;

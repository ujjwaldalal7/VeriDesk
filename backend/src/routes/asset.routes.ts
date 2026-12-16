import type { NextFunction, Request, Response } from "express";
import { Router } from "express";

import {
  assetHistory,
  assignAsset,
  createAsset,
  deleteAsset,
  employeeAssets,
  listAssets,
  myAssets,
  returnAsset,
  updateAsset
} from "../controllers/asset.controller.js";
import { authenticate } from "../middlewares/auth.js";
import { designatedApprovers } from "../services/clearance.service.js";
import type { AuthRequest } from "../types/auth.js";
import { ApiError } from "../utils/apiError.js";

const router = Router();

/** HR/Super admins, plus anyone designated as an IT clearance approver. */
const assetManager = async (req: Request, _res: Response, next: NextFunction) => {
  try {
    const auth = (req as AuthRequest).user!;
    if (auth.role === "SUPER_ADMIN" || auth.role === "HR_ADMIN") return next();

    const itApprovers = await designatedApprovers(auth.tenantId, "IT");
    if (itApprovers.includes(auth.userId)) return next();

    next(new ApiError(403, "You do not have permission for this action"));
  } catch (error) {
    next(error);
  }
};

router.use(authenticate);

// Everyone with an employee profile can see what they hold.
router.get("/mine", myAssets);
router.get("/employee/:employeeId", employeeAssets);

// Inventory management is an HR / IT-admin job.
router.get("/", assetManager, listAssets);
router.post("/", assetManager, createAsset);
router.patch("/:id", assetManager, updateAsset);
router.delete("/:id", assetManager, deleteAsset);
router.get("/:id/history", assetManager, assetHistory);
router.post("/:id/assign", assetManager, assignAsset);
router.post("/:id/return", assetManager, returnAsset);

export default router;

import { Router } from "express";

import {
  addCandidateNote,
  createCandidate,
  createJob,
  getCandidate,
  hireCandidate,
  listCandidates,
  listJobs,
  moveCandidate,
  nextEmployeeCode,
  recruitmentSummary,
  updateCandidate,
  updateJob
} from "../controllers/recruitment.controller.js";
import {
  downloadOfferPdf,
  resendOffer,
  sendOffer,
  withdrawOffer
} from "../controllers/offer.controller.js";
import { authenticate } from "../middlewares/auth.js";
import { authorize } from "../middlewares/authorize.js";

const router = Router();

router.use(authenticate, authorize("SUPER_ADMIN", "HR_ADMIN"));

router.get("/summary", recruitmentSummary);
router.get("/next-employee-code", nextEmployeeCode);

router.get("/jobs", listJobs);
router.post("/jobs", createJob);
router.patch("/jobs/:id", updateJob);

router.get("/candidates", listCandidates);
router.post("/candidates", createCandidate);
router.get("/candidates/:id", getCandidate);
router.patch("/candidates/:id", updateCandidate);
router.post("/candidates/:id/move", moveCandidate);
router.post("/candidates/:id/notes", addCandidateNote);
router.post("/candidates/:id/offer", sendOffer);
router.post("/candidates/:id/hire", hireCandidate);

router.post("/offers/:offerId/withdraw", withdrawOffer);
router.post("/offers/:offerId/resend", resendOffer);
router.get("/offers/:offerId/pdf", downloadOfferPdf);

export default router;

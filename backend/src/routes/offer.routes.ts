import { Router } from "express";

import {
  acceptOffer,
  declineOffer,
  downloadPublicOfferPdf,
  viewPublicOffer
} from "../controllers/offer.controller.js";
import { publicLinkLimiter } from "../middlewares/rateLimit.js";

/** Candidate-facing, token-protected endpoints. No login is required. */
const router = Router();
router.use(publicLinkLimiter);

router.get("/:token", viewPublicOffer);
router.get("/:token/pdf", downloadPublicOfferPdf);
router.post("/:token/accept", acceptOffer);
router.post("/:token/decline", declineOffer);

export default router;

import { ESTIMATE_DISCLAIMER } from "../services/trips.service.js";
import { getSamplePlans } from "../services/sampleTrips.service.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const samples = asyncHandler(async (req, res) => {
  sendSuccess(res, { trips: await getSamplePlans(), disclaimer: ESTIMATE_DISCLAIMER });
});

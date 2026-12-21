import { listPublicFestivals } from "../services/festivals.service.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const listFestivals = asyncHandler(async (req, res) => {
  sendSuccess(res, await listPublicFestivals());
});

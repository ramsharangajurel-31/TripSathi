import * as expenses from "../services/expenses.service.js";
import * as sustainability from "../services/sustainability.service.js";
import * as share from "../services/share.service.js";
import * as checklist from "../services/checklist.service.js";
import * as readiness from "../services/readiness.service.js";
import * as tripsService from "../services/trips.service.js";
import { serializePlan, serializeTrip } from "../services/tripSerializer.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const createTrip = asyncHandler(async (req, res) => {
  const trip = await tripsService.createTrip(req.user, req.valid.body);
  sendSuccess(res, serializeTrip(trip), { status: 201 });
});

export const previewTrip = asyncHandler(async (req, res) => {
  const { plan, feasibility } = await tripsService.previewTripWithFeasibility(req.valid.body);
  sendSuccess(res, { ...serializePlan(plan), feasibility, disclaimer: tripsService.ESTIMATE_DISCLAIMER });
});

export const listTrips = asyncHandler(async (req, res) => {
  const { items, meta } = await tripsService.listTrips(req.user._id, req.valid.query);
  sendSuccess(res, items, { meta });
});

export const getTrip = asyncHandler(async (req, res) => {
  const trip = await tripsService.getTrip(req.user._id, req.valid.params.id);
  sendSuccess(res, { ...serializeTrip(trip), role: trip.accessRole });
});

export const updateTrip = asyncHandler(async (req, res) => {
  const trip = await tripsService.updateTrip(req.user._id, req.valid.params.id, req.valid.body);
  sendSuccess(res, { ...serializeTrip(trip), role: trip.accessRole });
});

export const setSaved = asyncHandler(async (req, res) => {
  const trip = await tripsService.setSaved(req.user._id, req.valid.params.id, req.valid.body.saved);
  sendSuccess(res, serializeTrip(trip));
});

export const deleteTrip = asyncHandler(async (req, res) => {
  await tripsService.deleteTrip(req.user._id, req.valid.params.id);
  sendSuccess(res, { deleted: true, id: req.valid.params.id });
});

export const regenerateTrip = asyncHandler(async (req, res) => {
  const trip = await tripsService.regenerateTrip(req.user._id, req.valid.params.id, req.valid.body);
  sendSuccess(res, serializeTrip(trip));
});

export const simulate = asyncHandler(async (req, res) => {
  const { simulated, ...result } = await tripsService.simulate(req.user._id, req.valid.params.id, req.valid.body);
  sendSuccess(res, { ...result, simulated: serializePlan(simulated), disclaimer: tripsService.WHAT_IF_DISCLAIMER });
});

export const simulateBoard = asyncHandler(async (req, res) => {
  sendSuccess(res, await tripsService.simulateBoard(req.user._id, req.valid.params.id, req.valid.body));
});

export const getSensitivity = asyncHandler(async (req, res) => {
  sendSuccess(res, await tripsService.getTripSensitivity(req.user._id, req.valid.params.id, req.valid.query));
});

export const saveSimulation = asyncHandler(async (req, res) => {
  const trip = await tripsService.saveSimulation(req.user, req.valid.params.id, req.valid.body);
  sendSuccess(res, serializeTrip(trip), { status: 201 });
});

export const getOptimization = asyncHandler(async (req, res) => {
  sendSuccess(res, await tripsService.getTripOptimization(req.user._id, req.valid.params.id, req.valid.query));
});

export const getFeasibility = asyncHandler(async (req, res) => {
  sendSuccess(res, await tripsService.getTripFeasibility(req.user._id, req.valid.params.id, req.valid.query));
});

export const getSustainability = asyncHandler(async (req, res) => {
  sendSuccess(res, await sustainability.getTripSustainability(req.user._id, req.valid.params.id));
});

export const getWeatherPlan = asyncHandler(async (req, res) => {
  sendSuccess(res, await tripsService.getTripWeatherPlan(req.user._id, req.valid.params.id));
});

export const applyWeatherProposal = asyncHandler(async (req, res) => {
  const trip = await tripsService.applyWeatherProposal(req.user._id, req.valid.params.id, req.valid.body);
  sendSuccess(res, serializeTrip(trip));
});

export const getAlternatives = asyncHandler(async (req, res) => {
  sendSuccess(res, await tripsService.getTripAlternatives(req.user._id, req.valid.params.id, req.valid.query));
});

export const compareTrips = asyncHandler(async (req, res) => {
  const { a, b, priority } = req.valid.body;
  sendSuccess(res, await tripsService.compareOwnedTrips(req.user._id, a, b, { priority }));
});

export const listVersions = asyncHandler(async (req, res) => {
  const { items, meta } = await tripsService.listVersions(req.user._id, req.valid.params.id);
  sendSuccess(res, items, { meta });
});

export const getVersion = asyncHandler(async (req, res) => {
  const { id, version } = req.valid.params;
  sendSuccess(res, await tripsService.getVersion(req.user._id, id, version));
});

export const restoreVersion = asyncHandler(async (req, res) => {
  const { id, version } = req.valid.params;
  const trip = await tripsService.restoreVersion(req.user._id, id, version, req.valid.body.baseVersion);
  sendSuccess(res, serializeTrip(trip));
});

export const getChecklist = asyncHandler(async (req, res) => {
  sendSuccess(res, { items: await checklist.getChecklist(req.user._id, req.valid.params.id) });
});

export const saveChecklist = asyncHandler(async (req, res) => {
  sendSuccess(res, { items: await checklist.saveChecklist(req.user._id, req.valid.params.id, req.valid.body.items) });
});

export const resetChecklist = asyncHandler(async (req, res) => {
  sendSuccess(res, { items: await checklist.resetChecklist(req.user._id, req.valid.params.id) });
});

export const getShare = asyncHandler(async (req, res) => {
  sendSuccess(res, await share.getShare(req.user._id, req.valid.params.id));
});

export const startShare = asyncHandler(async (req, res) => {
  sendSuccess(res, await share.startShare(req.user._id, req.valid.params.id));
});

export const stopShare = asyncHandler(async (req, res) => {
  sendSuccess(res, await share.stopShare(req.user._id, req.valid.params.id));
});

export const getSharedTrip = asyncHandler(async (req, res) => {
  sendSuccess(res, await share.getSharedTrip(req.valid.params.token));
});

export const copySharedTrip = asyncHandler(async (req, res) => {
  const trip = await tripsService.copySharedTrip(req.user, req.valid.params.token, req.valid.body);
  sendSuccess(res, serializeTrip(trip), { status: 201 });
});

export const getExpenses = asyncHandler(async (req, res) => {
  sendSuccess(res, await expenses.getExpenses(req.user._id, req.valid.params.id));
});

export const saveExpenses = asyncHandler(async (req, res) => {
  sendSuccess(res, await expenses.saveExpenses(req.user._id, req.valid.params.id, req.valid.body.items));
});

export const duplicateTrip = asyncHandler(async (req, res) => {
  const trip = await tripsService.duplicateTrip(req.user, req.valid.params.id, req.valid.body);
  sendSuccess(res, serializeTrip(trip), { status: 201 });
});

export const getReadiness = asyncHandler(async (req, res) => {
  sendSuccess(res, await readiness.getTripReadiness(req.user._id, req.valid.params.id));
});

export const saveReadiness = asyncHandler(async (req, res) => {
  sendSuccess(res, await readiness.saveConfirmations(req.user._id, req.valid.params.id, req.valid.body.confirmed));
});

/** The trip as a calendar file. Sent as a download; owner only. */
export const exportCalendar = asyncHandler(async (req, res) => {
  const { fileName, text } = await readiness.exportCalendar(req.user._id, req.valid.params.id);
  res.set("Content-Type", "text/calendar; charset=utf-8");
  res.set("Content-Disposition", `attachment; filename="${fileName}"`);
  res.send(text);
});

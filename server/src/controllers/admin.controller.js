import * as catalog from "../services/adminCatalog.service.js";
import * as users from "../services/adminUsers.service.js";
import { getOverview } from "../services/adminStats.service.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

// ---------- Overview ----------

export const overview = asyncHandler(async (req, res) => {
  sendSuccess(res, await getOverview());
});

// ---------- Users ----------

export const listUsers = asyncHandler(async (req, res) => {
  const { items, meta } = await users.listUsers(req.valid.query);
  sendSuccess(res, items, { meta });
});

export const getUser = asyncHandler(async (req, res) => {
  sendSuccess(res, await users.getUser(req.valid.params.id));
});

export const setUserStatus = asyncHandler(async (req, res) => {
  sendSuccess(res, await users.setUserStatus(req.user, req.valid.params.id, req.valid.body.status));
});

export const deleteUser = asyncHandler(async (req, res) => {
  sendSuccess(res, await users.deleteUser(req.user, req.valid.params.id));
});

// ---------- Destinations ----------

export const listDestinations = asyncHandler(async (req, res) => {
  const { items, meta } = await catalog.listDestinations(req.valid.query);
  sendSuccess(res, items, { meta });
});

export const getDestination = asyncHandler(async (req, res) => {
  sendSuccess(res, await catalog.getDestination(req.valid.params.id));
});

export const createDestination = asyncHandler(async (req, res) => {
  sendSuccess(res, await catalog.createDestination(req.valid.body), { status: 201 });
});

export const updateDestination = asyncHandler(async (req, res) => {
  sendSuccess(res, await catalog.updateDestination(req.valid.params.id, req.valid.body));
});

export const deleteDestination = asyncHandler(async (req, res) => {
  sendSuccess(res, await catalog.deleteDestination(req.valid.params.id));
});

// ---------- Attractions and activities ----------

function itemHandlers(service) {
  return {
    list: asyncHandler(async (req, res) => {
      const { items, meta } = await service.list(req.valid.query);
      sendSuccess(res, items, { meta });
    }),
    get: asyncHandler(async (req, res) => sendSuccess(res, await service.get(req.valid.params.id))),
    create: asyncHandler(async (req, res) =>
      sendSuccess(res, await service.create(req.valid.body), { status: 201 })
    ),
    update: asyncHandler(async (req, res) =>
      sendSuccess(res, await service.update(req.valid.params.id, req.valid.body))
    ),
    remove: asyncHandler(async (req, res) => sendSuccess(res, await service.remove(req.valid.params.id))),
  };
}

export const attractionHandlers = itemHandlers(catalog.attractions);
export const activityHandlers = itemHandlers(catalog.activities);

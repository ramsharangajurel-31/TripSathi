// Data that belongs to the signed-in person (their trips, notifications).
// It is cached in memory for speed, and forgotten on every login, logout and
// ended session, so it can never show up for the next person on the same
// browser.

import { clearOfflineData } from "../utils/offline";

const resources = new Set();

export function registerUserResource(resource) {
  resources.add(resource);
  return resource;
}

export function resetUserData() {
  resources.forEach((resource) => resource.reset());
  clearOfflineData(); // saved offline trip copies belong to the person who is leaving
}
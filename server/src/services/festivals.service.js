import { Festival } from "../models/index.js";

/**
 * The festivals travelers see: active ones only, with every dated occurrence.
 * There are only a few dozen, so the whole list is returned and the website
 * picks the month. An occurrence tells the traveler its status, its source and
 * the day it was checked, so nothing here claims more than the data supports.
 */
export async function listPublicFestivals() {
  const rows = await Festival.find({ status: "active" }).sort({ name: 1 });
  return rows.map((row) => row.toJSON());
}

import mongoose from "mongoose";

import { schemaOptions } from "./shared.js";

const { Schema } = mongoose;

export const AUDIT_ACTIONS = ["create", "update", "delete", "status", "verify"];
export const AUDIT_ENTITIES = ["user", "destination", "attraction", "activity", "protected-area", "route-leg", "risk-profile", "festival", "audit-log"];

const changeSchema = new Schema(
  {
    field: { type: String, required: true, maxlength: 120 },
    from: { type: String, maxlength: 300 },
    to: { type: String, maxlength: 300 },
  },
  { _id: false }
);

/**
 * One line of the administrators' change history: who changed what, and when.
 * Written by the server after a change succeeds. There is no way to edit or
 * delete a line through the API. The administrator's name and email are
 * copied in, so the line still reads correctly if the account is deleted.
 */
const auditLogSchema = new Schema(
  {
    actor: { type: Schema.Types.ObjectId, ref: "User" },
    actorName: { type: String, trim: true, maxlength: 80, default: "" },
    actorEmail: { type: String, trim: true, maxlength: 254, default: "" },
    action: { type: String, enum: AUDIT_ACTIONS, required: true },
    entity: { type: String, enum: AUDIT_ENTITIES, required: true },
    entityId: { type: String, trim: true, maxlength: 80, default: "" },
    label: { type: String, trim: true, maxlength: 160, default: "" },
    changes: { type: [changeSchema], default: [] },
    note: { type: String, trim: true, maxlength: 300, default: "" },
  },
  schemaOptions()
);

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ entity: 1, createdAt: -1 });
auditLogSchema.index({ entity: 1, entityId: 1, createdAt: -1 });
auditLogSchema.index({ actor: 1, createdAt: -1 });

export default mongoose.model("AuditLog", auditLogSchema);

import mongoose from "mongoose";

const { Schema } = mongoose;

export const AI_FEATURES = ["chat", "trip-chat", "extract"];
export const AI_RETENTION_DAYS = 90;

/**
 * One line per AI call: who (or "visitor"), which feature, how many tokens,
 * how long it took and whether it worked. It never stores what was asked or
 * answered. Lines are deleted automatically after 90 days.
 */
const aiUsageSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User" }, // absent for a visitor
    feature: { type: String, enum: AI_FEATURES, required: true },
    provider: { type: String, maxlength: 20 },
    model: { type: String, maxlength: 100 },
    inputTokens: { type: Number, default: 0, min: 0 },
    outputTokens: { type: Number, default: 0, min: 0 },
    modelCalls: { type: Number, default: 0, min: 0 },
    latencyMs: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ["ok", "error"], required: true },
    errorCode: { type: String, maxlength: 60 },
    toolsUsed: { type: [String], default: [] },
    fallback: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false }, autoIndex: false }
);

aiUsageSchema.index({ createdAt: 1 }, { expireAfterSeconds: AI_RETENTION_DAYS * 24 * 60 * 60 });
aiUsageSchema.index({ feature: 1, createdAt: -1 });

export default mongoose.models.AiUsage || mongoose.model("AiUsage", aiUsageSchema);

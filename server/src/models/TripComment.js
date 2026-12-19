import mongoose from "mongoose";

import { COMMENT_MAX_LENGTH } from "../constants.js";
import { schemaOptions } from "./shared.js";

const { Schema } = mongoose;

// A short comment from a member of a trip (the owner included).
const tripCommentSchema = new Schema(
  {
    trip: { type: Schema.Types.ObjectId, ref: "Trip", required: true },
    author: { type: Schema.Types.ObjectId, ref: "User", required: true, immutable: true },
    text: { type: String, required: [true, "Write a comment."], trim: true, minlength: 1, maxlength: COMMENT_MAX_LENGTH },
  },
  schemaOptions()
);

tripCommentSchema.index({ trip: 1, createdAt: -1 });
tripCommentSchema.index({ author: 1 });

export default mongoose.model("TripComment", tripCommentSchema);

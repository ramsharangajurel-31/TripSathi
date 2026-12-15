// Password reset and email verification. Both work the same way: a long random
// token goes in the emailed link, and only its hash is stored, so a copy of the
// database cannot be used to take over an account. A link works once and
// expires. Every answer about "does this email exist" is the same.

import crypto from "node:crypto";

import { env } from "../config/env.js";
import { User } from "../models/index.js";
import { badRequest } from "../utils/httpError.js";
import { logger } from "../utils/logger.js";
import { hashPassword } from "../utils/password.js";
import { sendMail } from "./mailer.js";
import { revokeAllForUser } from "./session.service.js";

export const RESET_MINUTES = 30;
export const VERIFY_HOURS = 24;
export const RESEND_SECONDS = 60;

export const newToken = () => crypto.randomBytes(32).toString("base64url");
export const hashLinkToken = (token) => crypto.createHash("sha256").update(String(token)).digest("hex");

const link = (path, token) => `${env.clientOrigins[0]}${path}?token=${encodeURIComponent(token)}`;
const tooSoon = (sentAt, now) => sentAt && now - new Date(sentAt).getTime() < RESEND_SECONDS * 1000;

const INVALID_RESET = () => badRequest("This reset link is not valid any more. Ask for a new one.", undefined, "RESET_LINK_INVALID");
const INVALID_VERIFY = () => badRequest("This verification link is not valid any more. Ask for a new one.", undefined, "VERIFY_LINK_INVALID");

// ---------- Password reset ----------

/** Sends a reset link if the account exists and is active. Says nothing about whether it does. */
export async function requestPasswordReset(email, now = Date.now()) {
  const user = await User.findOne({ email, status: "active" }).select("+passwordReset");
  if (!user || tooSoon(user.passwordReset?.sentAt, now)) return;

  const token = newToken();
  await User.updateOne(
    { _id: user._id },
    { $set: { passwordReset: { tokenHash: hashLinkToken(token), expiresAt: new Date(now + RESET_MINUTES * 60_000), sentAt: new Date(now) } } }
  );

  await sendMail({
    to: user.email,
    subject: "Reset your TripSathi password",
    text: `Hello ${user.fullName},\n\nSomeone asked to reset the password of your TripSathi account. Open this link to choose a new one (it works once, for ${RESET_MINUTES} minutes):\n\n${link("/reset-password", token)}\n\nIf it was not you, ignore this email. Your password stays as it is.`,
  });
}

/** Sets a new password from a reset link, and signs the account out everywhere. */
export async function resetPassword({ token, password }, now = Date.now()) {
  const user = await User.findOne({
    "passwordReset.tokenHash": hashLinkToken(token),
    "passwordReset.expiresAt": { $gt: new Date(now) },
    status: "active",
  }).select("+passwordReset");
  if (!user) throw INVALID_RESET();

  const passwordHash = await hashPassword(password);

  // Only while the same link is still stored: two uses at the same moment cannot both win.
  const result = await User.updateOne(
    { _id: user._id, "passwordReset.tokenHash": user.passwordReset.tokenHash },
    {
      $set: { passwordHash, passwordChangedAt: new Date(now), ...(user.emailVerifiedAt ? {} : { emailVerifiedAt: new Date(now) }) },
      $unset: { passwordReset: 1 },
      $inc: { tokenVersion: 1 },
    }
  );
  if (result.modifiedCount !== 1) throw INVALID_RESET();

  await revokeAllForUser(user._id, "password");
}

// ---------- Email verification ----------

/** Sends a verification link. Returns false when one was sent a moment ago. Never throws. */
export async function sendVerification(userId, now = Date.now()) {
  try {
    const user = await User.findById(userId).select("+emailVerification");
    if (!user || user.emailVerifiedAt || tooSoon(user.emailVerification?.sentAt, now)) return false;

    const token = newToken();
    await User.updateOne(
      { _id: user._id },
      { $set: { emailVerification: { tokenHash: hashLinkToken(token), expiresAt: new Date(now + VERIFY_HOURS * 3_600_000), sentAt: new Date(now) } } }
    );

    return await sendMail({
      to: user.email,
      subject: "Confirm your email for TripSathi",
      text: `Hello ${user.fullName},\n\nConfirm that this is your email address so you can recover your account if you forget your password:\n\n${link("/verify-email", token)}\n\nThe link works once, for ${VERIFY_HOURS} hours.`,
    });
  } catch (error) {
    logger.error({ err: error }, "Could not send a verification email");
    return false;
  }
}

/** Confirms the email behind a link. */
export async function verifyEmail(token, now = Date.now()) {
  const user = await User.findOne({
    "emailVerification.tokenHash": hashLinkToken(token),
    "emailVerification.expiresAt": { $gt: new Date(now) },
  }).select("+emailVerification");
  if (!user) throw INVALID_VERIFY();

  const result = await User.updateOne(
    { _id: user._id, "emailVerification.tokenHash": user.emailVerification.tokenHash },
    { $set: { emailVerifiedAt: new Date(now) }, $unset: { emailVerification: 1 } }
  );
  if (result.modifiedCount !== 1) throw INVALID_VERIFY();
}

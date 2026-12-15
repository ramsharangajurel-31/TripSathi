// Sends the emails the app needs (password reset, email verification).
//
//  - in automated tests: nothing is sent; messages are kept in memory (getOutbox)
//  - with SMTP_HOST set: sent through that SMTP server (needs `npm install nodemailer`)
//  - otherwise, in development: the message is printed in the server console,
//    so the link can be opened without any email account
//  - otherwise (production without SMTP): nothing is sent, and a warning is logged
//
// A failure to send never breaks the request that asked for it: it is logged,
// and the person can ask again.

import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";

const outbox = [];
export const getOutbox = () => outbox;
export const clearOutbox = () => {
  outbox.length = 0;
};

let transport = null;

async function getTransport() {
  if (transport) return transport;

  let nodemailer;
  try {
    ({ default: nodemailer } = await import("nodemailer"));
  } catch {
    throw new Error("SMTP_HOST is set but nodemailer is not installed. Run: npm install nodemailer");
  }

  transport = nodemailer.createTransport({
    host: env.mail.host,
    port: env.mail.port,
    secure: env.mail.port === 465,
    auth: env.mail.user ? { user: env.mail.user, pass: env.mail.pass } : undefined,
  });
  return transport;
}

/** message: { to, subject, text }. Resolves to true when it was sent (or kept, in tests). */
export async function sendMail({ to, subject, text }) {
  const message = { from: env.mail.from, to, subject, text };

  if (env.isTest) {
    outbox.push(message);
    return true;
  }

  if (env.mail.host) {
    try {
      await (await getTransport()).sendMail(message);
      return true;
    } catch (error) {
      logger.error({ err: error }, "Could not send an email");
      return false;
    }
  }

  if (!env.isProduction) {
    console.log(`\n--- Email (development: not sent, no SMTP_HOST) ---\nTo: ${to}\nSubject: ${subject}\n\n${text}\n---\n`);
    return true;
  }

  logger.warn("An email was not sent because SMTP_HOST is not set.");
  return false;
}

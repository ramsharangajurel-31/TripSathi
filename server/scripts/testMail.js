// Sends ONE test email, to check the SMTP settings in server/.env.
//
//   node scripts/testMail.js you@example.com
//
// It prints which server it used and whether the message was accepted. It never
// prints the SMTP password. With SMTP_HOST empty (development), the message is
// only printed in this console, exactly as the app does for real emails.

import { env } from "../src/config/env.js";
import { sendMail } from "../src/services/mailer.js";

const to = process.argv[2];

if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
  console.error("Give the address to send to:  node scripts/testMail.js you@example.com");
  process.exit(1);
}

console.log("From      :", env.mail.from);
console.log("To        :", to);
console.log("SMTP host :", env.mail.host || "(empty: the message will only be printed below)");
if (env.mail.host) {
  console.log("SMTP port :", env.mail.port);
  console.log("SMTP user :", env.mail.user || "(none)");
  console.log("Password  :", env.mail.pass ? "set" : "NOT SET");

  try {
    await import("nodemailer");
  } catch {
    console.error("\nnodemailer is not installed. Run:  npm install");
    process.exit(1);
  }
}
console.log("");

const sent = await sendMail({
  to,
  subject: "TripSathi test email",
  text: "If you can read this, TripSathi can send email.\n\nYou can ignore this message.",
});

if (sent) {
  console.log(env.mail.host ? "Accepted by the SMTP server. Check the inbox (and the spam folder)." : "Done (development mode: nothing was sent).");
  process.exit(0);
}

console.error("The email was NOT sent. The reason is in the log line above (look for \"Could not send an email\").");
process.exit(1);

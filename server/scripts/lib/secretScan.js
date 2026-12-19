// Looks for things that must never be committed: database URLs with a real
// password, API keys and private keys. Pure: give it text, get findings.
// It prints the kind and the line, NEVER the secret itself.

// Passwords that are known placeholders or test values.
export const ALLOWED_FAKE_PASSWORDS = new Set(["secret", "p", "p@ss", "FakePassw0rdForTests", "PASSWORD", "password", "YOUR_PASSWORD", "<password>", "<db_password>", "xxxx"]);

const RULES = [
  { kind: "database URL with a password", pattern: /mongodb(?:\+srv)?:\/\/([^:/\s"'`<>]+):([^@\s"'`]+)@/g, password: 2 },
  { kind: "OpenAI-style API key", pattern: /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}/g },
  { kind: "AWS access key id", pattern: /\bAKIA[0-9A-Z]{16}\b/g },
  { kind: "Google API key", pattern: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { kind: "GitHub token", pattern: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/g },
  { kind: "private key block", pattern: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g },
];

/** Returns [{ kind, line }] for one file's text. Placeholders (<...>, ${...}, known fakes) are allowed. */
export function scanText(text) {
  const findings = [];
  const lines = String(text).split(/\r?\n/);

  lines.forEach((line, index) => {
    for (const rule of RULES) {
      for (const match of line.matchAll(rule.pattern)) {
        if (rule.password) {
          const password = match[rule.password].replace(/^<|>$/g, "");
          if (ALLOWED_FAKE_PASSWORDS.has(password) || /^\$\{.*\}$/.test(password) || password.length < 8) continue;
        }
        findings.push({ kind: rule.kind, line: index + 1 });
      }
    }
  });
  return findings;
}

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { scanText } from "../scripts/lib/secretScan.js";
import { scanProject } from "../scripts/scanSecrets.js";

// Fake values are built from pieces so this file never trips the scanner itself.
const url = (user, pass) => ["mongodb+srv://", user, ":", pass, "@cluster0.example.mongodb.net/db"].join("");

describe("secret scanner", () => {
  it("flags a database URL with a real-looking password, by line, without printing it", () => {
    const found = scanText(`ok\nconst u = "${url("app", "Xk29dLq81Zm")}";`);
    assert.deepEqual(found, [{ kind: "database URL with a password", line: 2 }]);
    assert.equal(JSON.stringify(found).includes("Xk29dLq81Zm"), false);
  });

  it("allows placeholders and the known test password", () => {
    assert.deepEqual(scanText(url("app", "<password>")), []);
    assert.deepEqual(scanText(url("app", "${DB_PASSWORD}")), []);
    assert.deepEqual(scanText(url("app", "FakePassw0rdForTests")), []);
    assert.deepEqual(scanText("mongodb://localhost:27017/tripsathi"), []);
  });

  it("flags API keys and private key blocks", () => {
    assert.equal(scanText(["sk", "-", "a".repeat(30)].join("")).length, 1);
    assert.equal(scanText(["AKIA", "ABCDEFGHIJKLMNOP"].join("")).length, 1);
    assert.equal(scanText(["-----BEGIN ", "PRIVATE KEY-----"].join("")).length, 1);
  });

  it("ignores ordinary prose and code", () => {
    assert.deepEqual(scanText("const skip = 1; // task-list, sk-short"), []);
  });

  it("finds nothing in the committed project", () => {
    assert.deepEqual(scanProject(), []);
  });
});

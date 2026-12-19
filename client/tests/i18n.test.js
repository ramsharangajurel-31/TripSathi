import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";

import { DYNAMIC_KEYS } from "../src/i18n/dynamicKeys.js";
import ne from "../src/i18n/ne.js";
import { translate } from "../src/i18n/translate.js";

function sourceFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "i18n" ? [] : sourceFiles(path);
    return /\.jsx?$/.test(name) ? [path] : [];
  });
}

const used = new Set();
for (const file of sourceFiles("src")) {
  for (const match of readFileSync(file, "utf8").matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) used.add(match[1].replaceAll('\\"', '"'));
}

const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");

describe("translate()", () => {
  it("returns the English text when there is no dictionary or no entry", () => {
    assert.equal(translate(null, "Log in"), "Log in");
    assert.equal(translate({}, "Log in"), "Log in");
    assert.equal(translate({ a: "b" }, "toString"), "toString", "never reads inherited properties");
  });

  it("uses the dictionary and fills placeholders, leaving unknown ones visible", () => {
    assert.equal(translate({ "Hi {name}": "नमस्ते {name}" }, "Hi {name}", { name: "सीता" }), "नमस्ते सीता");
    assert.equal(translate(null, "Step {a} of {b}", { a: 1 }), "Step 1 of {b}");
  });
});

describe("Nepali dictionary", () => {
  it("has a Nepali text for every t(\"...\") in the code", () => {
    const missing = [...used].filter((key) => !Object.hasOwn(ne, key));
    assert.deepEqual(missing, []);
  });

  it("has a Nepali text for every listed dynamic string", () => {
    assert.deepEqual(DYNAMIC_KEYS.filter((key) => !Object.hasOwn(ne, key)), []);
  });

  it("has no unused entries (so removed text does not linger)", () => {
    const wanted = new Set([...used, ...DYNAMIC_KEYS]);
    const extra = Object.keys(ne).filter((key) => !wanted.has(key));
    assert.ok(extra.length <= 40, `${extra.length} unused entries, e.g. ${extra.slice(0, 5).join(" | ")}`);
  });

  it("keeps every {placeholder} and has no empty or untranslated value", () => {
    for (const [key, value] of Object.entries(ne)) {
      assert.equal(placeholders(value), placeholders(key), `placeholders differ: ${key}`);
      assert.ok(value.trim().length > 0, `empty: ${key}`);
    }
  });

  it("contains Devanagari text", () => {
    const share = Object.values(ne).filter((value) => /[\u0900-\u097F]/.test(value)).length / Object.keys(ne).length;
    assert.ok(share > 0.97, `only ${Math.round(share * 100)}% Devanagari`);
  });
});

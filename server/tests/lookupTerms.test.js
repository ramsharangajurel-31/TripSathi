import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { alternativeTerms, nominatimQuery } from "../scripts/lib/lookupTerms.js";

describe("second lookup pass: search terms", () => {
  it("never repeats the term that was already tried", () => {
    const terms = alternativeTerms("Sarangkot", "Sarangkot");
    assert.ok(!terms.some((term) => term.toLowerCase() === "sarangkot"));
  });

  it("drops the kind-of-place words", () => {
    const terms = alternativeTerms("Kyanjin Gompa", "Kyanjin Gompa");
    assert.ok(terms.includes("Kyanjin"));
  });

  it("tries the place's own name and common spellings", () => {
    const terms = alternativeTerms("Samagaun", "Samagaon village");
    assert.ok(terms.includes("Samagaon village"));
    assert.ok(terms.some((term) => /samagaon$/i.test(term)));
  });

  it("gives at most six terms, with no duplicates and none too short", () => {
    const terms = alternativeTerms("Chhatreshwari Temple", "Chhatreshwari Temple of Dang Bhagawati");
    assert.ok(terms.length <= 6);
    assert.equal(new Set(terms.map((term) => term.toLowerCase())).size, terms.length);
    assert.ok(terms.every((term) => term.length >= 3));
  });

  it("builds a plain search for OpenStreetMap", () => {
    assert.equal(nominatimQuery("Tilicho Lake", "Manang"), "Tilicho Lake Manang Nepal");
    assert.equal(nominatimQuery("Tilicho Lake"), "Tilicho Lake Nepal");
  });
});

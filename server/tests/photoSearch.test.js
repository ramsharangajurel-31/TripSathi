import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { isFreeLicence, isPlausible, nameWords } from "../scripts/lib/photoSearch.js";

describe("photo search helpers", () => {
  it("accepts only free licences", () => {
    for (const ok of ["CC BY-SA 4.0", "CC BY 2.0", "CC0", "Public domain"]) assert.equal(isFreeLicence(ok), true, ok);
    for (const bad of ["CC BY-NC 2.0", "CC BY-ND 4.0", "All rights reserved", ""]) assert.equal(isFreeLicence(bad), false, bad);
  });

  it("takes the identifying words of a name", () => {
    assert.deepEqual(nameWords("Rani Mahal"), ["rani", "mahal"]);
    assert.deepEqual(nameWords("Chitwan National Park"), ["chitwan"]);
  });

  it("accepts a wide JPEG whose name mentions the place", () => {
    assert.equal(isPlausible("File:Rani Mahal, Palpa.jpg", 3000, "Rani Mahal"), true);
  });

  it("rejects the wrong kind of file, small files and other places", () => {
    assert.equal(isPlausible("File:Rani Mahal map.jpg", 3000, "Rani Mahal"), false);
    assert.equal(isPlausible("File:Rani Mahal.png", 3000, "Rani Mahal"), false);
    assert.equal(isPlausible("File:Rani Mahal.jpg", 640, "Rani Mahal"), false);
    assert.equal(isPlausible("File:Bhaktapur square.jpg", 3000, "Rani Mahal"), false);
  });
});

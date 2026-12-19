import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { AUDIT_CSV_COLUMNS, auditToCsv, csvCell, MAX_AUDIT_EXPORT } from "../src/services/auditExport.js";
import { MIN_RETENTION_DAYS, cutoffFor, parsePruneArgs } from "../src/services/auditRetention.js";
import { MAX_PAIRS, findNearDuplicates, normalizeName, oneEditApart } from "../src/services/duplicates.js";
import { countRequest, getCounters, resetCounters } from "../src/services/health/counters.js";

describe("near-duplicate names", () => {
  it("ignores spacing, punctuation, case and accents", () => {
    assert.equal(normalizeName("Phewa  Lake"), normalizeName("phewa-lake"));
    assert.equal(normalizeName("Café"), "cafe");
    assert.equal(normalizeName("  "), "");
  });

  it("knows one-letter differences", () => {
    assert.equal(oneEditApart("pashupatinath", "pashupatinaht"), false); // two letters swapped is two edits
    assert.equal(oneEditApart("pashupatinath", "pashupatinatx"), true); // one changed
    assert.equal(oneEditApart("pashupatinath", "pashupatinat"), true); // one removed
    assert.equal(oneEditApart("pashupatinat", "pashupatinath"), true); // one added
    assert.equal(oneEditApart("abc", "abc"), false);
    assert.equal(oneEditApart("abcdef", "abcdefgh"), false);
  });

  it("reports names that are the same apart from spacing or punctuation", () => {
    const pairs = findNearDuplicates([
      { id: "1", name: "Phewa Lake", scope: "d1" },
      { id: "2", name: "Phewa-Lake", scope: "d1" },
      { id: "3", name: "Phewa Lake", scope: "d2" }, // another destination: not compared
    ]);
    assert.equal(pairs.length, 1);
    assert.deepEqual([pairs[0].a.id, pairs[0].b.id, pairs[0].reason], ["1", "2", "same"]);
  });

  it("reports one-letter differences only for names of 8 or more letters", () => {
    const long = findNearDuplicates([
      { id: "1", name: "Pashupatinath", scope: "d" },
      { id: "2", name: "Pashupatinatx", scope: "d" },
    ]);
    assert.equal(long[0].reason, "one-letter");

    const short = findNearDuplicates([
      { id: "1", name: "Bhaktapur", scope: "d" }, // 9 letters: counts
      { id: "2", name: "Bhaktapor", scope: "d" },
      { id: "3", name: "Patan", scope: "e" },
      { id: "4", name: "Pitan", scope: "e" }, // 5 letters: ignored
    ]);
    assert.equal(short.length, 1);
    assert.equal(short[0].a.id, "1");
  });

  it("does not report different names, empty names, or more than the cap", () => {
    assert.deepEqual(findNearDuplicates([{ id: "1", name: "Boudhanath Stupa", scope: "d" }, { id: "2", name: "Swayambhunath Stupa", scope: "d" }]), []);
    assert.deepEqual(findNearDuplicates([{ id: "1", name: "!!!", scope: "d" }, { id: "2", name: "---", scope: "d" }]), []);

    const many = Array.from({ length: 40 }, (_, index) => ({ id: String(index), name: "Same Name!", scope: "d" }));
    assert.equal(findNearDuplicates(many).length, MAX_PAIRS);
  });
});

describe("change history export", () => {
  const row = {
    createdAt: "2027-03-01T10:00:00.000Z",
    actorName: "Ram, Admin",
    actorEmail: "ram@example.com",
    action: "update",
    entity: "destination",
    label: "=HYPERLINK(\"x\")",
    entityId: "abc",
    changes: [{ field: "altitudeM", from: "1400", to: "1500" }],
    note: "line1\nline2",
  };

  it("writes a header, a BOM and CRLF lines", () => {
    const text = auditToCsv([row]);
    assert.ok(text.startsWith("\uFEFFWhen (UTC),Who,Email,Action,What,Name,Record id,Changes,Note\r\n"));
    assert.equal(text.split("\r\n").length, 3); // header, one row, trailing empty
  });

  it("quotes commas, doubles quotes, flattens newlines and blocks formulas", () => {
    const text = auditToCsv([row]);
    assert.match(text, /"Ram, Admin"/);
    assert.match(text, /"'=HYPERLINK\(""x""\)"/);
    assert.match(text, /altitudeM: 1400 -> 1500/);
    assert.match(text, /line1 line2/);
    assert.equal(csvCell("-5"), "-5"); // a plain number is not a formula
    assert.equal(csvCell("+cmd"), "'+cmd");
    assert.equal(csvCell("@x"), "'@x");
    assert.equal(csvCell(null), "");
  });

  it("has the documented limit and one column per field", () => {
    assert.equal(MAX_AUDIT_EXPORT, 10000);
    assert.equal(AUDIT_CSV_COLUMNS.length, 9);
    assert.equal(auditToCsv([]), "\uFEFFWhen (UTC),Who,Email,Action,What,Name,Record id,Changes,Note\r\n");
  });
});

describe("audit retention arguments", () => {
  it("reads --days and --yes", () => {
    assert.deepEqual(parsePruneArgs(["--days", "365"]), { days: 365, yes: false });
    assert.deepEqual(parsePruneArgs(["--days=90", "--yes"]), { days: 90, yes: true });
  });

  it("refuses missing, tiny, fractional or unknown options", () => {
    assert.throws(() => parsePruneArgs([]), /--days/);
    assert.throws(() => parsePruneArgs(["--days", "abc"]), /--days/);
    assert.throws(() => parsePruneArgs(["--days", "29"]), new RegExp(`at least ${MIN_RETENTION_DAYS}`));
    assert.throws(() => parsePruneArgs(["--days", "30.5"]), /--days/);
    assert.throws(() => parsePruneArgs(["--days", "60", "--all"]), /Unknown option/);
  });

  it("works out the cutoff date", () => {
    const now = Date.UTC(2027, 5, 1);
    assert.equal(cutoffFor(30, now).toISOString().slice(0, 10), "2027-05-02");
    assert.equal(cutoffFor(365, now).toISOString().slice(0, 10), "2026-06-01");
  });
});

describe("system counters", () => {
  it("count server errors, rate limits and failed sign-ins only", () => {
    resetCounters(1000);
    countRequest({ method: "GET", path: "/api/trips", status: 200 });
    countRequest({ method: "GET", path: "/api/trips", status: 404 });
    countRequest({ method: "GET", path: "/api/trips", status: 500 });
    countRequest({ method: "POST", path: "/api/ai/chat", status: 429 });
    countRequest({ method: "POST", path: "/api/auth/login", status: 401 });
    countRequest({ method: "GET", path: "/api/users/me", status: 401 }); // not a failed sign-in
    countRequest({ method: "POST", path: "/api/auth/login/", status: 401 });

    const counters = getCounters(61_000);
    assert.equal(counters.requests, 7);
    assert.equal(counters.serverErrors, 1);
    assert.equal(counters.rateLimited, 1);
    assert.equal(counters.failedLogins, 2);
    assert.equal(counters.uptimeSeconds, 60);
  });
});

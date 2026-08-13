import { describe, expect, it } from "vitest";
import { EvidenceError, EvidenceLedger } from "../src/research/evidence-ledger.js";
import type { BrowserSnapshot } from "../src/types.js";

const snapshot: BrowserSnapshot = {
  url: "https://example.com/research",
  title: "Primary research",
  text: "The controlled study enrolled 240 participants and reported a 17 percent improvement after twelve weeks.",
  links: [],
  fields: [],
  injectionSignals: [],
};

describe("EvidenceLedger", () => {
  it("grounds evidence in the latest snapshot and hashes it", () => {
    const ledger = new EvidenceLedger();
    const record = ledger.addFromSnapshot(
      "The study enrolled 240 participants.",
      "The controlled study enrolled 240 participants",
      snapshot,
    );
    expect(record.url).toBe(snapshot.url);
    expect(record.contentHash).toMatch(/^[a-f0-9]{64}$/);
    expect(ledger.list()).toHaveLength(1);
  });

  it("deduplicates the same source excerpt", () => {
    const ledger = new EvidenceLedger();
    const first = ledger.addFromSnapshot("Enrollment size is stated.", "The controlled study enrolled 240 participants", snapshot);
    const second = ledger.addFromSnapshot("A different wording.", "The controlled study enrolled 240 participants", snapshot);
    expect(second.id).toBe(first.id);
    expect(ledger.list()).toHaveLength(1);
  });

  it("rejects fabricated excerpts", () => {
    const ledger = new EvidenceLedger();
    expect(() =>
      ledger.addFromSnapshot("An unsupported result was claimed.", "The study proved a completely different result.", snapshot),
    ).toThrow(EvidenceError);
  });
});

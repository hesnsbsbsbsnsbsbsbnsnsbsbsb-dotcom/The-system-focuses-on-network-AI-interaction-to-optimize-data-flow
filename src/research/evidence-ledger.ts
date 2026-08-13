import { createHash, randomUUID } from "node:crypto";
import type { BrowserSnapshot, EvidenceRecord } from "../types.js";

function normalizeText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export class EvidenceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EvidenceError";
  }
}

export class EvidenceLedger {
  readonly #records: EvidenceRecord[] = [];
  readonly #keys = new Set<string>();

  addFromSnapshot(claim: string, excerpt: string, snapshot: BrowserSnapshot): EvidenceRecord {
    const normalizedClaim = normalizeText(claim);
    const normalizedExcerpt = normalizeText(excerpt);
    const normalizedPage = normalizeText(snapshot.text);

    if (normalizedClaim.length < 5 || normalizedClaim.length > 500) {
      throw new EvidenceError("Evidence claims must contain 5 to 500 characters.");
    }
    if (normalizedExcerpt.length < 20 || normalizedExcerpt.length > 1_200) {
      throw new EvidenceError("Evidence excerpts must contain 20 to 1,200 characters.");
    }
    if (!normalizedPage.includes(normalizedExcerpt)) {
      throw new EvidenceError("The excerpt is not present in the most recent browser snapshot.");
    }

    const contentHash = createHash("sha256").update(normalizedExcerpt).digest("hex");
    const key = `${snapshot.url}|${contentHash}`;
    const existing = this.#records.find((record) => `${record.url}|${record.contentHash}` === key);
    if (existing) return existing;

    const record: EvidenceRecord = {
      id: randomUUID(),
      claim: normalizedClaim,
      excerpt: normalizedExcerpt,
      url: snapshot.url,
      title: snapshot.title || new URL(snapshot.url).hostname,
      collectedAt: new Date().toISOString(),
      contentHash,
    };
    this.#records.push(record);
    this.#keys.add(key);
    return record;
  }

  list(): EvidenceRecord[] {
    return this.#records.map((record) => ({ ...record }));
  }
}

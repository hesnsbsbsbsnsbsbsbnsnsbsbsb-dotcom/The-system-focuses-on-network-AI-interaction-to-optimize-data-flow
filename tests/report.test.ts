import { describe, expect, it } from "vitest";
import { buildResearchReport } from "../src/research/report.js";

describe("buildResearchReport", () => {
  it("renders numbered findings, provenance, and limitations", () => {
    const report = buildResearchReport({
      input: { query: "What happened in the study?", allowDomains: [], maxSteps: 10 },
      summary: "The study reported an improvement.",
      limitations: "Only one source was available.",
      generatedAt: "2026-08-14T00:00:00.000Z",
      evidence: [
        {
          id: "e1",
          claim: "The outcome improved.",
          excerpt: "The measured outcome improved by seventeen percent.",
          url: "https://example.com/study",
          title: "Study results",
          collectedAt: "2026-08-14T00:00:00.000Z",
          contentHash: "a".repeat(64),
        },
      ],
    });
    expect(report).toContain("### 1. The outcome improved. [1]");
    expect(report).toContain("[Study results](https://example.com/study)");
    expect(report).toContain("SHA-256");
    expect(report).toContain("Only one source was available.");
  });
});

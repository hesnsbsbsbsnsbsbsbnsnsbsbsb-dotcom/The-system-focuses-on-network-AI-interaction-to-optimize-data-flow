import type { EvidenceRecord, ResearchTaskInput } from "../types.js";

function escapeMarkdown(text: string): string {
  return text.replace(/([\\`*_[\]<>])/g, "\\$1");
}

function quoteMarkdown(text: string): string {
  return text
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
}

export function buildResearchReport(args: {
  input: ResearchTaskInput;
  summary: string;
  limitations: string;
  evidence: EvidenceRecord[];
  generatedAt?: string;
}): string {
  const generatedAt = args.generatedAt ?? new Date().toISOString();
  const findings = args.evidence.length
    ? args.evidence
        .map(
          (record, index) =>
            `### ${index + 1}. ${escapeMarkdown(record.claim)} [${index + 1}]\n\n${quoteMarkdown(record.excerpt)}`,
        )
        .join("\n\n")
    : "No source excerpt met the evidence requirements.";

  const sources = args.evidence.length
    ? args.evidence
        .map(
          (record, index) =>
            `${index + 1}. [${escapeMarkdown(record.title)}](${record.url}) — accessed ${record.collectedAt}; ` +
            `SHA-256 \`${record.contentHash}\``,
        )
        .join("\n")
    : "No sources recorded.";

  return `# LumenTrail research report

**Question:** ${escapeMarkdown(args.input.query)}  
**Generated:** ${generatedAt}  
**Evidence items:** ${args.evidence.length}

## Executive summary

${args.summary.trim() || "The agent did not provide a final summary."}

## Evidence-backed findings

${findings}

## Sources and provenance

${sources}

## Limitations

${args.limitations.trim() || "No limitations were supplied. Verify important claims against the linked primary sources."}

---

This report separates model synthesis from verbatim source excerpts. A hash identifies the normalized excerpt captured during the run; it does not prove that the remote page will remain unchanged.
`;
}

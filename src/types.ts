import { z } from "zod";

const domainSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(253)
  .regex(/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/);

export const researchTaskInputSchema = z.object({
  query: z.string().trim().min(5).max(2_000),
  allowDomains: z.array(domainSchema).max(20).default([]),
  maxSteps: z.coerce.number().int().min(4).max(30).default(16),
});

export type ResearchTaskInput = z.infer<typeof researchTaskInputSchema>;

export type TaskStatus = "queued" | "running" | "completed" | "failed" | "cancelled";

export type TimelineEventType =
  | "status"
  | "action"
  | "observation"
  | "evidence"
  | "warning"
  | "complete";

export type TimelineEvent = {
  id: string;
  at: string;
  type: TimelineEventType;
  message: string;
  meta?: Record<string, unknown>;
};

export type BrowserLink = {
  ref: string;
  text: string;
  href: string;
};

export type BrowserField = {
  ref: string;
  type: string;
  label: string;
  placeholder: string;
};

export type BrowserSnapshot = {
  url: string;
  title: string;
  text: string;
  links: BrowserLink[];
  fields: BrowserField[];
  injectionSignals: string[];
};

export type EvidenceRecord = {
  id: string;
  claim: string;
  excerpt: string;
  url: string;
  title: string;
  collectedAt: string;
  contentHash: string;
};

export type ResearchTask = {
  id: string;
  createdAt: string;
  updatedAt: string;
  input: ResearchTaskInput;
  status: TaskStatus;
  events: TimelineEvent[];
  evidence: EvidenceRecord[];
  summary?: string;
  limitations?: string;
  report?: string;
  error?: string;
};

export type AgentEvent = Omit<TimelineEvent, "id" | "at">;

export type AgentResult = {
  summary: string;
  limitations: string;
  evidence: EvidenceRecord[];
};

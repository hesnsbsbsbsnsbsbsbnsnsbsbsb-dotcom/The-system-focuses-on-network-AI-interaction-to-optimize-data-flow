import { z } from "zod";

const booleanFromEnv = z
  .enum(["true", "false", "1", "0"])
  .default("true")
  .transform((value) => value === "true" || value === "1");

const envSchema = z.object({
  HOST: z.string().default("127.0.0.1"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(8787),
  OPENAI_API_KEY: z.string().min(1).optional(),
  OPENAI_MODEL: z.string().min(1).default("gpt-5.6"),
  HEADLESS: booleanFromEnv,
  MAX_CONCURRENT_TASKS: z.coerce.number().int().min(1).max(8).default(2),
  DEFAULT_MAX_STEPS: z.coerce.number().int().min(4).max(30).default(16),
  MAX_PAGE_CHARS: z.coerce.number().int().min(4_000).max(100_000).default(24_000),
  BROWSER_TIMEOUT_MS: z.coerce.number().int().min(3_000).max(120_000).default(20_000),
  SEARCH_URL_TEMPLATE: z
    .string()
    .refine((value) => value.includes("{query}"), "SEARCH_URL_TEMPLATE must contain {query}")
    .default("https://www.google.com/search?q={query}"),
});

export type AppConfig = {
  host: string;
  port: number;
  openAiApiKey?: string;
  openAiModel: string;
  headless: boolean;
  maxConcurrentTasks: number;
  defaultMaxSteps: number;
  maxPageChars: number;
  browserTimeoutMs: number;
  searchUrlTemplate: string;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.parse(env);
  return {
    host: parsed.HOST,
    port: parsed.PORT,
    ...(parsed.OPENAI_API_KEY ? { openAiApiKey: parsed.OPENAI_API_KEY } : {}),
    openAiModel: parsed.OPENAI_MODEL,
    headless: parsed.HEADLESS,
    maxConcurrentTasks: parsed.MAX_CONCURRENT_TASKS,
    defaultMaxSteps: parsed.DEFAULT_MAX_STEPS,
    maxPageChars: parsed.MAX_PAGE_CHARS,
    browserTimeoutMs: parsed.BROWSER_TIMEOUT_MS,
    searchUrlTemplate: parsed.SEARCH_URL_TEMPLATE,
  };
}

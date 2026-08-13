import type { AppConfig } from "../config.js";
import { ResearchAgent } from "../agent/research-agent.js";
import { PlaywrightBrowserSession } from "../browser/playwright-session.js";
import { buildResearchReport } from "../research/report.js";
import { TaskStore } from "./task-store.js";

export class TaskRunner {
  readonly #config: AppConfig;
  readonly #store: TaskStore;
  readonly #queue: string[] = [];
  #active = 0;

  constructor(config: AppConfig, store: TaskStore) {
    this.#config = config;
    this.#store = store;
  }

  enqueue(taskId: string): void {
    this.#queue.push(taskId);
    this.#drain();
  }

  stats(): { active: number; queued: number; limit: number } {
    return {
      active: this.#active,
      queued: this.#queue.length,
      limit: this.#config.maxConcurrentTasks,
    };
  }

  #drain(): void {
    while (this.#active < this.#config.maxConcurrentTasks) {
      const taskId = this.#queue.shift();
      if (!taskId) return;
      this.#active += 1;
      void this.#execute(taskId).finally(() => {
        this.#active -= 1;
        this.#drain();
      });
    }
  }

  async #execute(taskId: string): Promise<void> {
    const task = this.#store.getRequired(taskId);
    const apiKey = this.#config.openAiApiKey;
    if (!apiKey) {
      this.#store.update(taskId, { status: "failed", error: "OPENAI_API_KEY is not configured." });
      this.#store.appendEvent(taskId, { type: "warning", message: "Provider key is not configured" });
      return;
    }

    const browser = new PlaywrightBrowserSession(this.#config, task.input.allowDomains);
    this.#store.update(taskId, { status: "running" });
    this.#store.appendEvent(taskId, {
      type: "status",
      message: `Research started with ${this.#config.openAiModel}`,
    });

    try {
      const agent = new ResearchAgent({
        apiKey,
        model: this.#config.openAiModel,
        input: task.input,
        browser,
        onEvent: (event) => this.#store.appendEvent(taskId, event),
      });
      const result = await agent.run();
      const report = buildResearchReport({
        input: task.input,
        summary: result.summary,
        limitations: result.limitations,
        evidence: result.evidence,
      });
      this.#store.update(taskId, {
        status: "completed",
        summary: result.summary,
        limitations: result.limitations,
        evidence: result.evidence,
        report,
      });
      this.#store.appendEvent(taskId, {
        type: "complete",
        message: `Report ready with ${result.evidence.length} evidence item${result.evidence.length === 1 ? "" : "s"}`,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Research task failed.";
      this.#store.update(taskId, { status: "failed", error: message });
      this.#store.appendEvent(taskId, { type: "warning", message: `Task failed: ${message}` });
    } finally {
      await browser.close();
    }
  }
}

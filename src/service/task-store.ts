import { EventEmitter } from "node:events";
import { randomUUID } from "node:crypto";
import type { AgentEvent, ResearchTask, ResearchTaskInput } from "../types.js";

export class TaskStore {
  readonly #tasks = new Map<string, ResearchTask>();
  readonly #events = new EventEmitter();

  create(input: ResearchTaskInput): ResearchTask {
    const now = new Date().toISOString();
    const task: ResearchTask = {
      id: randomUUID(),
      createdAt: now,
      updatedAt: now,
      input,
      status: "queued",
      events: [],
      evidence: [],
    };
    this.#tasks.set(task.id, task);
    this.appendEvent(task.id, { type: "status", message: "Task queued" });
    return this.getRequired(task.id);
  }

  get(id: string): ResearchTask | undefined {
    const task = this.#tasks.get(id);
    return task ? structuredClone(task) : undefined;
  }

  getRequired(id: string): ResearchTask {
    const task = this.get(id);
    if (!task) throw new Error(`Task ${id} does not exist.`);
    return task;
  }

  list(): ResearchTask[] {
    return [...this.#tasks.values()]
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .map((task) => structuredClone(task));
  }

  update(id: string, patch: Partial<Omit<ResearchTask, "id" | "createdAt" | "input" | "events">>): ResearchTask {
    const task = this.#tasks.get(id);
    if (!task) throw new Error(`Task ${id} does not exist.`);
    Object.assign(task, patch, { updatedAt: new Date().toISOString() });
    this.#emit(task);
    return structuredClone(task);
  }

  appendEvent(id: string, event: AgentEvent): ResearchTask {
    const task = this.#tasks.get(id);
    if (!task) throw new Error(`Task ${id} does not exist.`);
    task.events.push({
      ...event,
      id: randomUUID(),
      at: new Date().toISOString(),
    });
    if (task.events.length > 250) task.events.splice(0, task.events.length - 250);
    task.updatedAt = new Date().toISOString();
    this.#emit(task);
    return structuredClone(task);
  }

  subscribe(id: string, listener: (task: ResearchTask) => void): () => void {
    const eventName = `task:${id}`;
    this.#events.on(eventName, listener);
    return () => this.#events.off(eventName, listener);
  }

  #emit(task: ResearchTask): void {
    this.#events.emit(`task:${task.id}`, structuredClone(task));
  }
}

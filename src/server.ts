import { join } from "node:path";
import { pathToFileURL } from "node:url";
import Fastify from "fastify";
import fastifyStatic from "@fastify/static";
import type { AppConfig } from "./config.js";
import { loadConfig } from "./config.js";
import { researchTaskInputSchema } from "./types.js";
import { TaskStore } from "./service/task-store.js";
import { TaskRunner } from "./service/task-runner.js";

export function createApp(config: AppConfig = loadConfig()) {
  const app = Fastify({
    logger: {
      level: process.env.LOG_LEVEL ?? "info",
      redact: ["req.headers.authorization", "req.headers.cookie", "*.openAiApiKey"],
    },
    bodyLimit: 64 * 1024,
    requestTimeout: 30_000,
  });
  const store = new TaskStore();
  const runner = new TaskRunner(config, store);

  app.addHook("onSend", async (_request, reply, payload) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("Referrer-Policy", "no-referrer");
    reply.header("X-Frame-Options", "DENY");
    reply.header(
      "Content-Security-Policy",
      "default-src 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    );
    return payload;
  });

  app.get("/health", async () => ({
    ok: true,
    providerReady: Boolean(config.openAiApiKey),
    model: config.openAiModel,
    runner: runner.stats(),
  }));

  app.get("/api/config", async () => ({
    providerReady: Boolean(config.openAiApiKey),
    model: config.openAiModel,
    defaultMaxSteps: config.defaultMaxSteps,
    maxConcurrentTasks: config.maxConcurrentTasks,
    safetyMode: "research-only",
  }));

  app.get("/api/tasks", async () => ({ tasks: store.list() }));

  app.get<{ Params: { id: string } }>("/api/tasks/:id", async (request, reply) => {
    const task = store.get(request.params.id);
    if (!task) return reply.code(404).send({ error: "Task not found." });
    return task;
  });

  app.post<{ Body: unknown }>("/api/tasks", async (request, reply) => {
    if (!config.openAiApiKey) {
      return reply.code(503).send({ error: "Set OPENAI_API_KEY on the server before starting a live research task." });
    }
    const parsed = researchTaskInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid task input.", details: parsed.error.flatten() });
    }
    const task = store.create(parsed.data);
    runner.enqueue(task.id);
    return reply.code(202).send(task);
  });

  app.get<{ Params: { id: string } }>("/api/tasks/:id/events", async (request, reply) => {
    const initial = store.get(request.params.id);
    if (!initial) return reply.code(404).send({ error: "Task not found." });

    reply.hijack();
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    const send = (task: typeof initial) => {
      reply.raw.write(`event: task\ndata: ${JSON.stringify(task)}\n\n`);
    };
    send(initial);
    const unsubscribe = store.subscribe(request.params.id, send);
    const heartbeat = setInterval(() => reply.raw.write(": heartbeat\n\n"), 15_000);
    request.raw.on("close", () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  });

  app.register(fastifyStatic, {
    root: join(process.cwd(), "src", "public"),
    prefix: "/",
    wildcard: false,
  });

  app.setNotFoundHandler((request, reply) => {
    if (request.url.startsWith("/api/")) return reply.code(404).send({ error: "API route not found." });
    return reply.sendFile("index.html");
  });

  app.setErrorHandler((error, _request, reply) => {
    app.log.error(error);
    if (reply.sent) return;
    void reply.code(500).send({ error: "Unexpected server error." });
  });

  return app;
}

async function start(): Promise<void> {
  const config = loadConfig();
  const app = createApp(config);
  await app.listen({ host: config.host, port: config.port });

  const shutdown = async () => {
    await app.close();
    process.exit(0);
  };
  process.once("SIGINT", () => void shutdown());
  process.once("SIGTERM", () => void shutdown());
}

const entryPath = process.argv[1];
if (entryPath && import.meta.url === pathToFileURL(entryPath).href) {
  void start();
}

const state = {
  config: null,
  activeTask: null,
  eventSource: null,
};

const elements = {
  form: document.querySelector("#research-form"),
  query: document.querySelector("#query"),
  domains: document.querySelector("#domains"),
  maxSteps: document.querySelector("#max-steps"),
  stepOutput: document.querySelector("#step-output"),
  launchButton: document.querySelector("#launch-button"),
  formError: document.querySelector("#form-error"),
  providerStatus: document.querySelector("#provider-status"),
  taskStatus: document.querySelector("#task-status"),
  timeline: document.querySelector("#timeline"),
  eventCount: document.querySelector("#event-count"),
  evidenceList: document.querySelector("#evidence-list"),
  evidenceCount: document.querySelector("#evidence-count"),
  report: document.querySelector("#report"),
  copyReport: document.querySelector("#copy-report"),
  downloadReport: document.querySelector("#download-report"),
  history: document.querySelector("#history"),
  refreshHistory: document.querySelector("#refresh-history"),
};

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

function formatTime(value) {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(value));
}

function shortHost(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "source";
  }
}

function setStatus(status) {
  const labels = {
    queued: "排队中",
    running: "研究进行中",
    completed: "报告已完成",
    failed: "任务失败",
    cancelled: "已取消",
    idle: "等待任务",
  };
  elements.taskStatus.className = `task-status ${status}`;
  elements.taskStatus.querySelector("span").textContent = labels[status] || status;
  const busy = status === "queued" || status === "running";
  elements.launchButton.disabled = busy || !state.config?.providerReady;
  elements.launchButton.querySelector("span").textContent = busy ? "研究运行中" : "启动研究";
}

function node(tag, className, text) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (text !== undefined) item.textContent = text;
  return item;
}

function renderTimeline(events) {
  elements.eventCount.textContent = `${events.length} event${events.length === 1 ? "" : "s"}`;
  if (!events.length) return;
  const fragment = document.createDocumentFragment();
  for (const event of events) {
    const item = node("div", `timeline-item ${event.type}`);
    const rail = node("div", "timeline-rail");
    rail.append(node("i", "timeline-dot"));
    const body = node("div", "timeline-body");
    const meta = node("div", "timeline-meta");
    meta.append(node("span", "event-type", event.type), node("time", "", formatTime(event.at)));
    body.append(meta, node("p", "", event.message));
    if (event.meta?.url) {
      const source = node("a", "event-source", shortHost(event.meta.url));
      source.href = event.meta.url;
      source.target = "_blank";
      source.rel = "noreferrer noopener";
      body.append(source);
    }
    item.append(rail, body);
    fragment.append(item);
  }
  elements.timeline.className = "timeline";
  elements.timeline.replaceChildren(fragment);
  elements.timeline.scrollTop = elements.timeline.scrollHeight;
}

function renderEvidence(records) {
  elements.evidenceCount.textContent = `${records.length} source${records.length === 1 ? "" : "s"}`;
  if (!records.length) return;
  const fragment = document.createDocumentFragment();
  records.forEach((record, index) => {
    const card = node("article", "evidence-card");
    const header = node("div", "evidence-card-header");
    header.append(node("span", "evidence-index", String(index + 1).padStart(2, "0")));
    const source = node("a", "evidence-source", shortHost(record.url));
    source.href = record.url;
    source.target = "_blank";
    source.rel = "noreferrer noopener";
    header.append(source);
    card.append(header, node("h4", "", record.claim), node("blockquote", "", record.excerpt));
    const hash = node("code", "evidence-hash", `sha256:${record.contentHash.slice(0, 14)}…`);
    card.append(hash);
    fragment.append(card);
  });
  elements.evidenceList.className = "evidence-list";
  elements.evidenceList.replaceChildren(fragment);
}

function renderReport(report) {
  elements.report.textContent = report || "任务完成后，这里会生成带编号引用、访问时间和内容哈希的 Markdown 报告。";
  elements.report.className = report ? "report" : "report empty-state";
  elements.copyReport.disabled = !report;
  elements.downloadReport.disabled = !report;
}

function renderTask(task) {
  state.activeTask = task;
  setStatus(task.status);
  renderTimeline(task.events || []);
  renderEvidence(task.evidence || []);
  renderReport(task.report);
  if (task.error) showError(task.error);
}

function showError(message) {
  elements.formError.textContent = message;
  elements.formError.hidden = false;
}

function clearError() {
  elements.formError.hidden = true;
  elements.formError.textContent = "";
}

function connectEvents(taskId) {
  state.eventSource?.close();
  const stream = new EventSource(`/api/tasks/${taskId}/events`);
  state.eventSource = stream;
  stream.addEventListener("task", (event) => {
    const task = JSON.parse(event.data);
    renderTask(task);
    if (["completed", "failed", "cancelled"].includes(task.status)) {
      stream.close();
      void loadHistory();
    }
  });
  stream.onerror = () => {
    if (!["completed", "failed", "cancelled"].includes(state.activeTask?.status)) {
      showError("实时事件连接已中断；可刷新近期任务重新查看状态。");
    }
  };
}

async function submitResearch(event) {
  event.preventDefault();
  clearError();
  const allowDomains = elements.domains.value
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  try {
    setStatus("queued");
    const task = await api("/api/tasks", {
      method: "POST",
      body: JSON.stringify({
        query: elements.query.value.trim(),
        allowDomains,
        maxSteps: Number(elements.maxSteps.value),
      }),
    });
    renderTask(task);
    connectEvents(task.id);
    document.querySelector("#workspace").scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    setStatus("idle");
    showError(error.message);
  }
}

function renderHistory(tasks) {
  if (!tasks.length) return;
  const fragment = document.createDocumentFragment();
  tasks.forEach((task) => {
    const button = node("button", "history-card");
    button.type = "button";
    const top = node("span", "history-card-top");
    top.append(node("span", `history-state ${task.status}`, task.status), node("time", "", formatTime(task.createdAt)));
    button.append(top, node("strong", "", task.input.query), node("small", "", `${task.evidence.length} evidence · ${task.input.maxSteps} max steps`));
    button.addEventListener("click", () => {
      renderTask(task);
      if (["queued", "running"].includes(task.status)) connectEvents(task.id);
      document.querySelector("#workspace").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    fragment.append(button);
  });
  elements.history.replaceChildren(fragment);
}

async function loadHistory() {
  try {
    const data = await api("/api/tasks");
    renderHistory(data.tasks || []);
  } catch {
    // History is non-critical; the primary task flow surfaces its own errors.
  }
}

async function initialize() {
  try {
    state.config = await api("/api/config");
    elements.maxSteps.value = String(state.config.defaultMaxSteps);
    elements.stepOutput.value = String(state.config.defaultMaxSteps);
    elements.providerStatus.textContent = state.config.providerReady
      ? `${state.config.model} · ready`
      : "需要配置 OPENAI_API_KEY";
    elements.providerStatus.classList.toggle("offline", !state.config.providerReady);
    elements.launchButton.disabled = !state.config.providerReady;
    if (!state.config.providerReady) {
      showError("服务已启动，但尚未配置 OPENAI_API_KEY。密钥只应保存在服务端 .env 中。");
    }
  } catch (error) {
    showError(`无法读取服务配置：${error.message}`);
  }
  await loadHistory();
}

elements.maxSteps.addEventListener("input", () => {
  elements.stepOutput.value = elements.maxSteps.value;
});
elements.form.addEventListener("submit", submitResearch);
elements.refreshHistory.addEventListener("click", loadHistory);
elements.copyReport.addEventListener("click", async () => {
  if (!state.activeTask?.report) return;
  await navigator.clipboard.writeText(state.activeTask.report);
  elements.copyReport.textContent = "已复制";
  setTimeout(() => (elements.copyReport.textContent = "复制"), 1_500);
});
elements.downloadReport.addEventListener("click", () => {
  if (!state.activeTask?.report) return;
  const url = URL.createObjectURL(new Blob([state.activeTask.report], { type: "text/markdown;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `lumentrail-${state.activeTask.id.slice(0, 8)}.md`;
  anchor.click();
  URL.revokeObjectURL(url);
});

void initialize();

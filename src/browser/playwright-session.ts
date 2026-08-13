import { chromium } from "playwright";
import type { Browser, BrowserContext, Page, Route } from "playwright";
import type { AppConfig } from "../config.js";
import type { BrowserSnapshot } from "../types.js";
import { detectPromptInjection } from "../security/content-guard.js";
import { UrlPolicy } from "../security/url-policy.js";
import type { BrowserSession } from "./browser-session.js";

const SAFE_FIELD_TYPES = new Set(["search", "text", "url"]);
const BLOCKED_FIELD_HINT = /pass|secret|token|credit|card|cvv|email|phone|address|login|sign.?in/i;

export class PlaywrightBrowserSession implements BrowserSession {
  readonly #config: AppConfig;
  readonly #policy: UrlPolicy;
  readonly #searchHost: string;
  #browser: Browser | undefined;
  #context: BrowserContext | undefined;
  #page: Page | undefined;

  constructor(config: AppConfig, allowDomains: string[]) {
    this.#config = config;
    this.#policy = new UrlPolicy(allowDomains);
    this.#searchHost = new URL(config.searchUrlTemplate.replace("{query}", "probe")).hostname;
  }

  async start(): Promise<void> {
    if (this.#page) return;
    this.#browser = await chromium.launch({
      headless: this.#config.headless,
      args: ["--disable-dev-shm-usage"],
    });
    this.#context = await this.#browser.newContext({
      acceptDownloads: false,
      ignoreHTTPSErrors: false,
      javaScriptEnabled: true,
      serviceWorkers: "block",
      viewport: { width: 1440, height: 960 },
    });
    this.#context.setDefaultTimeout(this.#config.browserTimeoutMs);
    this.#context.setDefaultNavigationTimeout(this.#config.browserTimeoutMs);
    await this.#context.route("**/*", (route) => this.#routeRequest(route));

    this.#page = await this.#context.newPage();
    this.#page.on("download", (download) => void download.cancel());
    this.#page.on("dialog", (dialog) => void dialog.dismiss());
  }

  async search(query: string): Promise<BrowserSnapshot> {
    const compactQuery = query.trim().slice(0, 500);
    if (!compactQuery) throw new Error("Search query cannot be empty.");
    const url = this.#config.searchUrlTemplate.replace("{query}", encodeURIComponent(compactQuery));
    await this.#policy.assertPublicUrl(url, false);
    await this.#getPage().goto(url, { waitUntil: "domcontentloaded" });
    return this.observe();
  }

  async navigate(rawUrl: string): Promise<BrowserSnapshot> {
    const url = await this.#policy.assertPublicUrl(rawUrl, true);
    await this.#getPage().goto(url.toString(), { waitUntil: "domcontentloaded" });
    return this.observe();
  }

  async observe(): Promise<BrowserSnapshot> {
    const page = this.#getPage();
    const maxChars = this.#config.maxPageChars;
    const snapshot = await page.evaluate((characterLimit) => {
      const isVisible = (element: Element): boolean => {
        const rect = element.getBoundingClientRect();
        const style = window.getComputedStyle(element);
        return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
      };

      document.querySelectorAll("[data-lumentrail-ref]").forEach((element) => {
        element.removeAttribute("data-lumentrail-ref");
      });

      let refIndex = 1;
      const links = Array.from(document.querySelectorAll("a[href]"))
        .filter(isVisible)
        .slice(0, 80)
        .map((element) => {
          const anchor = element as HTMLAnchorElement;
          const ref = `e${refIndex++}`;
          anchor.setAttribute("data-lumentrail-ref", ref);
          return {
            ref,
            text: (anchor.innerText || anchor.getAttribute("aria-label") || anchor.title || "link")
              .replace(/\s+/g, " ")
              .trim()
              .slice(0, 240),
            href: anchor.href,
          };
        });

      const fields = Array.from(document.querySelectorAll("input, textarea"))
        .filter(isVisible)
        .slice(0, 30)
        .map((element) => {
          const field = element as HTMLInputElement | HTMLTextAreaElement;
          const ref = `e${refIndex++}`;
          field.setAttribute("data-lumentrail-ref", ref);
          const explicitLabel = field.labels?.[0]?.innerText ?? "";
          return {
            ref,
            type: field instanceof HTMLInputElement ? field.type || "text" : "textarea",
            label: (explicitLabel || field.getAttribute("aria-label") || field.name || "field")
              .replace(/\s+/g, " ")
              .trim()
              .slice(0, 160),
            placeholder: (field.getAttribute("placeholder") || "").slice(0, 160),
          };
        });

      const contentRoot = document.querySelector("main, article") ?? document.body;
      const text = (contentRoot?.textContent ?? "")
        .replace(/\u00a0/g, " ")
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
        .slice(0, characterLimit);

      return {
        url: window.location.href,
        title: document.title.slice(0, 300),
        text,
        links,
        fields,
      };
    }, maxChars);

    return {
      ...snapshot,
      injectionSignals: detectPromptInjection(snapshot.text),
    };
  }

  async clickLink(ref: string): Promise<BrowserSnapshot> {
    this.#assertRef(ref);
    const page = this.#getPage();
    const locator = page.locator(`[data-lumentrail-ref="${ref}"]`);
    if ((await locator.count()) !== 1) throw new Error(`Link reference ${ref} is missing or ambiguous.`);
    const details = await locator.evaluate((element) => ({
      tag: element.tagName,
      href: element instanceof HTMLAnchorElement ? element.href : "",
    }));
    if (details.tag !== "A" || !details.href) {
      throw new Error("Research mode can click only ordinary links.");
    }
    await this.#policy.assertPublicUrl(details.href, true);
    await locator.click();
    await page.waitForLoadState("domcontentloaded").catch(() => undefined);
    return this.observe();
  }

  async fillSearch(ref: string, text: string): Promise<BrowserSnapshot> {
    this.#assertRef(ref);
    const locator = this.#getPage().locator(`[data-lumentrail-ref="${ref}"]`);
    if ((await locator.count()) !== 1) throw new Error(`Field reference ${ref} is missing or ambiguous.`);
    const attributes = await locator.evaluate((element) => ({
      tag: element.tagName,
      type: element instanceof HTMLInputElement ? element.type || "text" : "textarea",
      name: element.getAttribute("name") || "",
      label: element.getAttribute("aria-label") || "",
      autocomplete: element.getAttribute("autocomplete") || "",
    }));
    const hint = `${attributes.name} ${attributes.label} ${attributes.autocomplete}`;
    const safeTag = attributes.tag === "TEXTAREA" || attributes.tag === "INPUT";
    const safeType = attributes.tag === "TEXTAREA" || SAFE_FIELD_TYPES.has(attributes.type);
    const searchLike = attributes.type === "search" || /(?:^|\W)(?:search|query|q|keyword)(?:$|\W)|搜索|检索|关键词/i.test(hint);
    if (!safeTag || !safeType || !searchLike || BLOCKED_FIELD_HINT.test(hint)) {
      throw new Error("This field is outside the research-only input policy.");
    }
    await locator.fill(text.slice(0, 500));
    return this.observe();
  }

  async submitSearch(ref: string): Promise<BrowserSnapshot> {
    this.#assertRef(ref);
    const locator = this.#getPage().locator(`[data-lumentrail-ref="${ref}"]`);
    if ((await locator.count()) !== 1) throw new Error(`Field reference ${ref} is missing or ambiguous.`);
    const attributes = await locator.evaluate((element) => ({
      tag: element.tagName,
      type: element instanceof HTMLInputElement ? element.type || "text" : "textarea",
      name: element.getAttribute("name") || "",
      label: element.getAttribute("aria-label") || "",
      autocomplete: element.getAttribute("autocomplete") || "",
    }));
    const hint = `${attributes.name} ${attributes.label} ${attributes.autocomplete}`;
    const searchLike = attributes.type === "search" || /(?:^|\W)(?:search|query|q|keyword)(?:$|\W)|搜索|检索|关键词/i.test(hint);
    if (!searchLike || BLOCKED_FIELD_HINT.test(hint)) {
      throw new Error("Only a search-like field can be submitted.");
    }
    await locator.press("Enter");
    await this.#getPage().waitForLoadState("domcontentloaded").catch(() => undefined);
    return this.observe();
  }

  async scroll(direction: "up" | "down"): Promise<BrowserSnapshot> {
    await this.#getPage().evaluate((scrollDirection) => {
      window.scrollBy({
        top: scrollDirection === "down" ? Math.round(window.innerHeight * 0.8) : -Math.round(window.innerHeight * 0.8),
        behavior: "instant",
      });
    }, direction);
    return this.observe();
  }

  async goBack(): Promise<BrowserSnapshot> {
    await this.#getPage().goBack({ waitUntil: "domcontentloaded" });
    return this.observe();
  }

  async close(): Promise<void> {
    await this.#context?.close().catch(() => undefined);
    await this.#browser?.close().catch(() => undefined);
    this.#page = undefined;
    this.#context = undefined;
    this.#browser = undefined;
  }

  async #routeRequest(route: Route): Promise<void> {
    const request = route.request();
    if (["media", "font"].includes(request.resourceType())) {
      await route.abort("blockedbyclient");
      return;
    }
    const rawUrl = request.url();
    if (rawUrl.startsWith("data:") || rawUrl.startsWith("blob:") || rawUrl === "about:blank") {
      await route.continue();
      return;
    }
    try {
      const parsed = new URL(rawUrl);
      const isSearchDocument = request.resourceType() === "document" && parsed.hostname === this.#searchHost;
      const enforceAllowlist = request.resourceType() === "document" && !isSearchDocument;
      await this.#policy.assertPublicUrl(rawUrl, enforceAllowlist);
      await route.continue();
    } catch {
      await route.abort("blockedbyclient");
    }
  }

  #assertRef(ref: string): void {
    if (!/^e\d{1,4}$/.test(ref)) throw new Error("Invalid element reference.");
  }

  #getPage(): Page {
    if (!this.#page) throw new Error("Browser session has not been started.");
    return this.#page;
  }
}

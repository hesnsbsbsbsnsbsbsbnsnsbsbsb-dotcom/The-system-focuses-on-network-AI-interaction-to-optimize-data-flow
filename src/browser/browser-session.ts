import type { BrowserSnapshot } from "../types.js";

export interface BrowserSession {
  start(): Promise<void>;
  search(query: string): Promise<BrowserSnapshot>;
  navigate(url: string): Promise<BrowserSnapshot>;
  observe(): Promise<BrowserSnapshot>;
  clickLink(ref: string): Promise<BrowserSnapshot>;
  fillSearch(ref: string, text: string): Promise<BrowserSnapshot>;
  submitSearch(ref: string): Promise<BrowserSnapshot>;
  scroll(direction: "up" | "down"): Promise<BrowserSnapshot>;
  goBack(): Promise<BrowserSnapshot>;
  close(): Promise<void>;
}

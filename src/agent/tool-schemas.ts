type JsonSchema = {
  type: "object";
  properties: Record<string, unknown>;
  required: string[];
  additionalProperties: false;
};

type FunctionTool = {
  type: "function";
  name: string;
  description: string;
  strict: true;
  parameters: JsonSchema;
};

const noArguments: JsonSchema = {
  type: "object",
  properties: {},
  required: [],
  additionalProperties: false,
};

export const researchTools: FunctionTool[] = [
  {
    type: "function",
    name: "browser_search",
    description: "Search the public web in the isolated browser and return the visible result page.",
    strict: true,
    parameters: {
      type: "object",
      properties: { query: { type: "string", minLength: 1, maxLength: 500 } },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "browser_navigate",
    description: "Navigate the isolated browser to a public HTTP or HTTPS URL allowed by task policy.",
    strict: true,
    parameters: {
      type: "object",
      properties: { url: { type: "string", minLength: 8, maxLength: 2_000 } },
      required: ["url"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "browser_observe",
    description: "Read the current page's visible text, links, fields, title, and URL.",
    strict: true,
    parameters: noArguments,
  },
  {
    type: "function",
    name: "browser_click_link",
    description: "Click one observed ordinary link by its element reference. Buttons and arbitrary selectors are unavailable.",
    strict: true,
    parameters: {
      type: "object",
      properties: { ref: { type: "string", pattern: "^e[0-9]{1,4}$" } },
      required: ["ref"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "browser_fill_search",
    description: "Fill an observed search-like text field. Credential, identity, payment, and secret fields are blocked.",
    strict: true,
    parameters: {
      type: "object",
      properties: {
        ref: { type: "string", pattern: "^e[0-9]{1,4}$" },
        text: { type: "string", minLength: 1, maxLength: 500 },
      },
      required: ["ref", "text"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "browser_submit_search",
    description: "Press Enter in an observed search-like field; other forms are unavailable.",
    strict: true,
    parameters: {
      type: "object",
      properties: { ref: { type: "string", pattern: "^e[0-9]{1,4}$" } },
      required: ["ref"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "browser_scroll",
    description: "Scroll the current page by one viewport.",
    strict: true,
    parameters: {
      type: "object",
      properties: { direction: { type: "string", enum: ["up", "down"] } },
      required: ["direction"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "browser_back",
    description: "Return to the previous browser history entry.",
    strict: true,
    parameters: noArguments,
  },
  {
    type: "function",
    name: "collect_evidence",
    description: "Add an exact excerpt from the most recent page snapshot to the evidence ledger for a stated claim.",
    strict: true,
    parameters: {
      type: "object",
      properties: {
        claim: { type: "string", minLength: 5, maxLength: 500 },
        excerpt: { type: "string", minLength: 20, maxLength: 1_200 },
      },
      required: ["claim", "excerpt"],
      additionalProperties: false,
    },
  },
  {
    type: "function",
    name: "finish_research",
    description: "Finish the task with a concise evidence-based summary and explicit limitations.",
    strict: true,
    parameters: {
      type: "object",
      properties: {
        summary: { type: "string", minLength: 20, maxLength: 8_000 },
        limitations: { type: "string", minLength: 5, maxLength: 2_000 },
      },
      required: ["summary", "limitations"],
      additionalProperties: false,
    },
  },
];

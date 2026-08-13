import { describe, expect, it } from "vitest";
import { researchTools } from "../src/agent/tool-schemas.js";

describe("research tool schemas", () => {
  it("uses strict object schemas with every property required", () => {
    expect(researchTools.length).toBeGreaterThanOrEqual(8);
    for (const tool of researchTools) {
      expect(tool.strict, tool.name).toBe(true);
      expect(tool.parameters.additionalProperties, tool.name).toBe(false);
      expect(new Set(tool.parameters.required), tool.name).toEqual(
        new Set(Object.keys(tool.parameters.properties)),
      );
    }
  });

  it("does not expose generic code, selector, file, or account tools", () => {
    const names = researchTools.map((tool) => tool.name).join(" ");
    expect(names).not.toMatch(/script|javascript|selector|shell|file|login|credential|download|upload/i);
  });
});

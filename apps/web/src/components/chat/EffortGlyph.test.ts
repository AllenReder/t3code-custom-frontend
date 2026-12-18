import { describe, expect, it } from "vite-plus/test";

import { resolveEffortGlyph } from "./EffortGlyph";

const descriptor = (ids: ReadonlyArray<string>, promptInjectedValues?: ReadonlyArray<string>) => ({
  id: "effort",
  label: "Reasoning",
  type: "select" as const,
  options: ids.map((id) => ({ id, label: id[0]!.toUpperCase() + id.slice(1) })),
  ...(promptInjectedValues ? { promptInjectedValues } : {}),
});

describe("resolveEffortGlyph", () => {
  const claude = descriptor(
    ["low", "medium", "high", "xhigh", "max", "ultracode", "ultrathink"],
    ["ultrathink"],
  );

  const codex = descriptor(["low", "medium", "high", "xhigh", "max", "ultra", "persistent"]);

  it("fills the scale through Max and leaves named levels off it", () => {
    for (const model of [claude, codex]) {
      expect(resolveEffortGlyph(model, "xhigh")).toEqual({
        count: 5,
        filled: 4,
        special: null,
        label: "Xhigh",
      });
      expect(resolveEffortGlyph(model, "max")).toEqual({
        count: 5,
        filled: 5,
        special: null,
        label: "Max",
      });
    }
  });
});

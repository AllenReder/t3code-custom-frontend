import { describe, expect, it } from "vite-plus/test";

import { getGlassEngine } from "../liquid-glass/engine";

describe("liquid glass adapters", () => {
  it("gives the kit no engine while glass is disabled", () => {
    const root = document.documentElement;
    const wasDisabled = root.hasAttribute("data-glass-disabled");
    root.toggleAttribute("data-glass-disabled", true);
    using _restore = {
      [Symbol.dispose]: () => void root.toggleAttribute("data-glass-disabled", wasDisabled),
    };
    expect(getGlassEngine()).toBeNull();
  });
});

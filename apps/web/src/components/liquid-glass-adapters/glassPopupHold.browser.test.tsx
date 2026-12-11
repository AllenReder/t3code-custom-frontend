import "~/index.css";
import { Menu } from "@base-ui/react/menu";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { getGlassEngine } from "../liquid-glass/engine";
import { installGlassPopupHold } from "./glassPopupHold";

// The kit's own exit: a long animation on an empty child while the popup closes.
const KIT_HOLD_CSS = `
@keyframes kit-hold { to { opacity: 0 } }
[data-glass-popup][data-ending-style] > [data-glass-hold] { animation: kit-hold 60s linear forwards }
`;

function GlassMenu({ open }: { readonly open: boolean }) {
  return (
    <>
      <style>{KIT_HOLD_CSS}</style>
      <Menu.Root open={open}>
        <Menu.Trigger>Open</Menu.Trigger>
        <Menu.Portal>
          <Menu.Positioner>
            <Menu.Popup data-glass-popup>
              <span data-glass-hold="" />
              <Menu.Item>Rename</Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </>
  );
}

describe("liquid glass adapters", () => {
  it("keeps a closing popup mounted until the kit's glass is back", async () => {
    // router: false - the menu has no links.
    await using screen = await render(<GlassMenu open />, { router: false });
    using _hold = { [Symbol.dispose]: installGlassPopupHold(document) };
    const popup = page.getByRole("menu").element();
    const hold = popup.querySelector("[data-glass-hold]");

    await screen.rerender(<GlassMenu open={false} />);
    // Base UI waits only for the popup's own animations, and the kit's glass runs on the child.
    expect(popup.isConnected).toBe(true);
    expect(
      popup
        .getAnimations()
        .filter((animation) => animation instanceof CSSAnimation)
        .map((animation) => `${animation.animationName}:${animation.playState}`),
    ).toEqual(["lg-hold:running"]);

    for (const animation of hold?.getAnimations() ?? []) animation.finish();
    await expect.element(page.getByRole("menu")).not.toBeInTheDocument();
  });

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

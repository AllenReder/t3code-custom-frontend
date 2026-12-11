import "~/index.css";
import { describe, expect, it, vi } from "vite-plus/test";
import { commands, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { Checkbox } from "../ui/checkbox";
import { Switch } from "../ui/switch";

describe("glass controls", () => {
  it("drags a switch like a knob without changing what Base UI reports", async () => {
    const onCheckedChange = vi.fn();
    // router: false - nothing here navigates.
    await using screen = await render(
      <form className="flex items-center gap-24 p-8">
        <span data-testid="left" className="h-5 w-10" />
        <Switch name="notify" aria-label="Notify" onCheckedChange={onCheckedChange} />
        <span data-testid="right" className="h-5 w-10" />
      </form>,
      { router: false },
    );
    const notify = screen.getByRole("switch", { name: "Notify" });
    const left = screen.getByTestId("left");
    const right = screen.getByTestId("right");
    const form = () => new FormData(screen.container.querySelector("form") ?? undefined);
    await expect.element(notify).toHaveAttribute("data-glass-drawn");

    // Dragging the knob across the track turns it on once.
    await userEvent.hover(notify);
    await commands.pointerDown();
    await userEvent.hover(right);
    await commands.pointerUp();
    await expect.element(notify).toHaveAttribute("aria-checked", "true");
    expect(onCheckedChange).toHaveBeenCalledTimes(1);
    expect(form().get("notify")).toBe("on");

    // Dragging it out and back to where it began leaves it on and reports nothing.
    await userEvent.hover(notify);
    await commands.pointerDown();
    await userEvent.hover(left);
    await userEvent.hover(right);
    await commands.pointerUp();
    await expect.element(notify).toHaveAttribute("aria-checked", "true");
    expect(onCheckedChange).toHaveBeenCalledTimes(1);

    // A tap and the keyboard still toggle through Base UI.
    await userEvent.click(notify);
    await expect.element(notify).toHaveAttribute("aria-checked", "false");
    await userEvent.keyboard(" ");
    await expect.element(notify).toHaveAttribute("aria-checked", "true");
    expect(onCheckedChange).toHaveBeenCalledTimes(3);
  });

  it("leaves a control its CSS look where the glass is switched off", async () => {
    using _off = {
      [Symbol.dispose]: () => document.documentElement.removeAttribute("data-glass-disabled"),
    };
    document.documentElement.setAttribute("data-glass-disabled", "");
    // router: false - nothing here navigates.
    await using screen = await render(<Checkbox defaultChecked aria-label="Option" />, {
      router: false,
    });
    const option = screen.getByRole("checkbox", { name: "Option" });
    await expect.element(option).toBeVisible();
    expect(option.element().querySelector("canvas")).toBeNull();
    expect(option.element().hasAttribute("data-glass-drawn")).toBe(false);
    expect(option.element().querySelector("[data-slot=checkbox-indicator]")).not.toBeNull();
  });
});

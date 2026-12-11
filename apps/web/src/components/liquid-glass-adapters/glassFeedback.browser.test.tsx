import "~/index.css";
import { describe, expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { Alert, AlertTitle } from "../ui/alert";
import { Badge } from "../ui/badge";
import { Input } from "../ui/input";
import { Kbd } from "../ui/kbd";
import { ToastProvider, toastManager } from "../ui/toast";

describe("feedback glass", () => {
  // Clear glass redraws when the page behind it scrolls, and a settings page holds dozens of
  // fields: a field keeps its CSS look until it is touched, as an outline button does.
  it("gives a field a layer only while it is touched", async () => {
    await using screen = await render(<Input aria-label="Name" />, { router: false });
    const layer = () => screen.container.querySelector("[data-slot=input-control] canvas");

    expect(layer()).toBeNull();
    await userEvent.hover(page.getByLabelText("Name"));
    expect(layer()).not.toBeNull();
    await userEvent.unhover(page.getByLabelText("Name"));
    await expect.poll(layer, { timeout: 4000 }).toBeNull();

    await userEvent.tab();
    expect(layer()).not.toBeNull();
  });

  // A badge, a key cap and an alert are the look of their own fill, so their glass is the look.
  it("gives a badge, a key cap and an alert a layer at rest", async () => {
    await using screen = await render(
      <>
        <Badge>New</Badge>
        <Kbd>K</Kbd>
        <Alert>
          <AlertTitle>Heads up</AlertTitle>
        </Alert>
      </>,
      { router: false },
    );

    for (const slot of ["badge", "kbd", "alert"]) {
      expect(screen.container.querySelector(`[data-slot=${slot}] > canvas`)).not.toBeNull();
    }
  });

  it("shows a toast's dismiss button while the pointer is on it, and closes the toast", async () => {
    toastManager.add({ type: "info", title: "Branch pushed", timeout: 0 });
    await using _screen = await render(<ToastProvider>{null}</ToastProvider>);
    const dismiss = page.getByRole("button", { name: "Dismiss notification" });
    await expect.element(page.getByText("Branch pushed")).toBeVisible();

    const opacity = () => getComputedStyle(dismiss.element()).opacity;
    await expect.poll(opacity).toBe("0");
    await userEvent.hover(page.getByText("Branch pushed"));
    await expect.poll(opacity).toBe("1");

    await userEvent.click(dismiss);
    await expect.element(page.getByText("Branch pushed")).not.toBeInTheDocument();
  });
});

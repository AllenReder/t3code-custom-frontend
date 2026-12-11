import "~/index.css";
import { PlusIcon } from "lucide-react";
import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { Button } from "../ui/button";

const layerOf = (name: string) =>
  page.getByRole("button", { name, exact: true }).element().querySelector("canvas");

describe("button glass", () => {
  // Every mounted layer costs frames whenever anything near it moves, so only buttons whose look
  // is the glass carry one at rest; a ghost button gets one for as long as it is touched.
  it("gives a ghost button a layer only while it is touched", async () => {
    await using _screen = await render(
      <>
        <Button>Save</Button>
        <Button variant="ghost">More</Button>
        <Button variant="link">Docs</Button>
      </>,
      { router: false },
    );

    expect(layerOf("Save")).not.toBeNull();
    expect(layerOf("More")).toBeNull();
    expect(layerOf("Docs")).toBeNull();

    await userEvent.hover(page.getByRole("button", { name: "More" }));
    expect(layerOf("More")).not.toBeNull();

    await userEvent.unhover(page.getByRole("button", { name: "More" }));
    await expect.poll(() => layerOf("More"), { timeout: 4000 }).toBeNull();
    expect(layerOf("Save")).not.toBeNull();
  });

  it("delivers the click of a press that mounts the layer", async () => {
    const onClick = vi.fn();
    await using _screen = await render(
      <Button variant="ghost" onClick={onClick}>
        <PlusIcon />
        <span>Add</span>
      </Button>,
      { router: false },
    );

    await userEvent.click(page.getByRole("button", { name: "Add" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  // The kit's stylesheet goes to the front of <head>, and a layer it names there would come
  // before the app's own, so base styles would beat the components layer.
  it("leaves the order of the page's style layers alone", async () => {
    const lane = <div className="chat-content-lane" data-testid="lane" />;
    const screen = await render(<div style={{ width: 900 }}>{lane}</div>, { router: false });
    const margin = () => getComputedStyle(screen.getByTestId("lane").element()).marginLeft;
    const before = margin();
    expect(Number.parseFloat(before)).toBeGreaterThan(0);

    await screen.rerender(
      <div style={{ width: 900 }}>
        {lane}
        <Button>Save</Button>
      </div>,
    );
    expect(margin()).toBe(before);
  });
});

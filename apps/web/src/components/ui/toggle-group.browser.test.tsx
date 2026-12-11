import { useState } from "react";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import "~/index.css";
import { render } from "../../../test/render";
import { Toggle, ToggleGroup } from "./toggle-group";

function Views({ onValueChange }: { readonly onValueChange: (value: string[]) => void }) {
  const [view, setView] = useState("chat");
  return (
    <>
      <ToggleGroup
        aria-label="View"
        value={[view]}
        onValueChange={(next) => {
          onValueChange(next);
          if (next[0]) setView(next[0]);
        }}
      >
        <Toggle value="chat">Chat</Toggle>
        <Toggle value="diff">Diff</Toggle>
        <Toggle value="files">Files</Toggle>
      </ToggleGroup>
      <button type="button">After</button>
    </>
  );
}

it("a segmented group is a radio group the arrow keys select in", async () => {
  const onValueChange = vi.fn();
  // router: false - the group has no links.
  await using screen = await render(<Views onValueChange={onValueChange} />, { router: false });

  const radios = screen.getByRole("radiogroup", { name: "View" }).getByRole("radio");
  await expect.element(radios.nth(0)).toHaveAttribute("aria-checked", "true");
  await expect.element(radios.nth(1)).toHaveAttribute("aria-checked", "false");

  await userEvent.tab();
  await expect.element(radios.nth(0)).toHaveFocus();
  await userEvent.keyboard("{ArrowRight}");
  await expect.element(radios.nth(1)).toHaveAttribute("aria-checked", "true");
  await expect.element(radios.nth(1)).toHaveFocus();
  await userEvent.keyboard("{ArrowRight}{ArrowRight}");
  await expect.element(radios.nth(0)).toHaveAttribute("aria-checked", "true");

  await userEvent.tab();
  await expect.element(page.getByRole("button", { name: "After" })).toHaveFocus();

  onValueChange.mockClear();
  await userEvent.click(radios.nth(0));
  expect(onValueChange).not.toHaveBeenCalledWith([]);
  await expect.element(radios.nth(0)).toHaveAttribute("aria-checked", "true");
});

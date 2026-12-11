import "~/index.css";
import { describe, expect, it, vi } from "vite-plus/test";
import { createPortal } from "react-dom";
import { commands, page, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "../ui/menu";
import { PortalContainerContext } from "../ui/portal-container";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { installGlassPopupHold } from "./glassPopupHold";

// test/browserSetup.ts turns glass off for every browser test; these cases need the real popup.
function glassEnabled(): Disposable {
  const root = document.documentElement;
  const wasDisabled = root.hasAttribute("data-glass-disabled");
  root.removeAttribute("data-glass-disabled");
  const uninstall = installGlassPopupHold(document);
  return {
    [Symbol.dispose]: () => {
      uninstall();
      root.toggleAttribute("data-glass-disabled", wasDisabled);
    },
  };
}

function FileMenu({ onRename }: { readonly onRename: () => void }) {
  return (
    <Menu>
      <MenuTrigger>Actions</MenuTrigger>
      <MenuPopup>
        <MenuItem onClick={onRename}>Rename</MenuItem>
        <MenuItem>Fork</MenuItem>
        <MenuItem>Archive</MenuItem>
      </MenuPopup>
    </Menu>
  );
}

describe("glass popups keep Base UI's interaction", () => {
  it("opens on the press and selects the item the press is let go on", async () => {
    using _glass = glassEnabled();
    const onRename = vi.fn();
    // router: false - nothing here navigates.
    await using screen = await render(<FileMenu onRename={onRename} />, { router: false });
    const trigger = screen.getByRole("button", { name: "Actions" });

    await userEvent.hover(trigger);
    await commands.pointerDown();
    // The kit would wait for the release; Base UI does not.
    await expect.element(page.getByRole("menu")).toBeVisible();
    await expect.element(trigger).toHaveAttribute("aria-expanded", "true");
    expect(document.querySelector("[data-glass-popup]")).not.toBeNull();

    await userEvent.hover(page.getByRole("menuitem", { name: "Rename" }));
    await commands.pointerUp();
    expect(onRename).toHaveBeenCalledTimes(1);
    await expect.element(page.getByRole("menu"), { timeout: 8000 }).not.toBeInTheDocument();
  });

  it("opens, moves, types ahead, closes and returns focus with the keyboard alone", async () => {
    using _glass = glassEnabled();
    // router: false - nothing here navigates.
    await using screen = await render(<FileMenu onRename={vi.fn()} />, { router: false });
    const trigger = screen.getByRole("button", { name: "Actions" });

    trigger.element().focus();
    await userEvent.keyboard("{Enter}");
    await expect.element(page.getByRole("menu")).toBeVisible();
    await expect
      .element(page.getByRole("menuitem", { name: "Rename" }))
      .toHaveAttribute("data-highlighted");
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    await expect
      .element(page.getByRole("menuitem", { name: "Archive" }))
      .toHaveAttribute("data-highlighted");
    await userEvent.keyboard("f");
    await expect
      .element(page.getByRole("menuitem", { name: "Fork" }))
      .toHaveAttribute("data-highlighted");

    await userEvent.keyboard("{Escape}");
    await expect.element(page.getByRole("menu"), { timeout: 8000 }).not.toBeInTheDocument();
    await expect.element(trigger).toHaveFocus();
  });

  it("opens a select from the keyboard and picks with Enter", async () => {
    using _glass = glassEnabled();
    const onValueChange = vi.fn();
    // router: false - nothing here navigates.
    await using screen = await render(
      <Select defaultValue="opus" onValueChange={onValueChange}>
        <SelectTrigger aria-label="Model">
          <SelectValue />
        </SelectTrigger>
        <SelectPopup>
          <SelectItem value="opus">Opus</SelectItem>
          <SelectItem value="sonnet">Sonnet</SelectItem>
        </SelectPopup>
      </Select>,
      { router: false },
    );
    const trigger = screen.getByRole("combobox", { name: "Model" });
    trigger.element().focus();
    await userEvent.keyboard("{ArrowDown}");
    await expect.element(page.getByRole("listbox")).toBeVisible();
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(onValueChange).toHaveBeenCalledWith("sonnet", expect.anything());
    await expect.element(page.getByRole("listbox"), { timeout: 8000 }).not.toBeInTheDocument();
    await expect.element(trigger).toHaveFocus();
  });

  it("shows and releases a menu drawn into a pop-out window", async () => {
    using _glass = glassEnabled();
    const child = window.open("about:blank", "t3-popup-glass-test", "popup");
    expect(child).not.toBeNull();
    if (!child) return;
    // The pop-out makes its nodes with this page's document (threadPopoutStore).
    Object.defineProperties(child.document, {
      createElement: { value: document.createElement.bind(document) },
      createElementNS: { value: document.createElementNS.bind(document) },
      createTextNode: { value: document.createTextNode.bind(document) },
      createComment: { value: document.createComment.bind(document) },
      createDocumentFragment: { value: document.createDocumentFragment.bind(document) },
    });
    using _childHold = { [Symbol.dispose]: installGlassPopupHold(child.document) };
    for (const node of document.head.querySelectorAll("style, link[rel=stylesheet]")) {
      child.document.head.appendChild(node.cloneNode(true));
    }
    const container = document.createElement("div");
    const popups = document.createElement("div");
    child.document.body.append(container, popups);
    using _close = { [Symbol.dispose]: () => child.close() };
    // router: false - nothing here navigates.
    await using _screen = await render(
      createPortal(
        <PortalContainerContext value={popups}>
          <FileMenu onRename={vi.fn()} />
        </PortalContainerContext>,
        container,
      ),
      { router: false },
    );
    const trigger = await vi.waitFor(() => {
      const button = child.document.querySelector("button");
      expect(button).not.toBeNull();
      return button!;
    });

    trigger.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
    // The kit's springs run on this page's frames and reveal the list inside the other window.
    await expect
      .poll(
        () => {
          const list = child.document.querySelector("[data-glass-list]");
          return list && getComputedStyle(list).opacity;
        },
        { timeout: 8000 },
      )
      .toBe("1");
    expect(child.document.querySelector("[data-glass-ghost]")).not.toBeNull();

    child.document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await expect
      .poll(() => child.document.querySelector("[data-slot=menu-popup]"), { timeout: 8000 })
      .toBeNull();
  });
});

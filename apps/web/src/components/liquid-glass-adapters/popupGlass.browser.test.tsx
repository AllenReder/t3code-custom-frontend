import "~/index.css";
import { describe, expect, it, vi } from "vite-plus/test";
import { useRef } from "react";
import { createPortal } from "react-dom";
import { commands, page, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import {
  Combobox,
  ComboboxItem,
  ComboboxList,
  ComboboxPopup,
  ComboboxSearchInput,
  ComboboxTrigger,
} from "../ui/combobox";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "../ui/menu";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { PortalContainerContext } from "../ui/portal-container";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { installGlassLastInput } from "./glassLastInput";

// test/browserSetup.ts turns glass off for every browser test; these cases need the real popup.
function glassEnabled(): Disposable {
  const root = document.documentElement;
  const wasDisabled = root.hasAttribute("data-glass-disabled");
  root.removeAttribute("data-glass-disabled");
  const uninstall = installGlassLastInput(document);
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
    using _childHold = { [Symbol.dispose]: installGlassLastInput(child.document) };
    for (const node of document.head.querySelectorAll("style, link[rel=stylesheet]")) {
      child.document.head.appendChild(node.cloneNode(true));
    }
    const container = document.createElement("div");
    const popups = document.createElement("div");
    child.document.body.append(container, popups);
    // Under the menu this page is red and the pop-out is green: the glass refracts the pop-out's.
    const paint = (doc: Document, colour: string) => {
      const block = document.createElement("div");
      block.style.cssText = `position:fixed;inset:0;background:${colour}`;
      doc.body.append(block);
      return { [Symbol.dispose]: () => block.remove() };
    };
    using _red = paint(document, "rgb(255 0 0)");
    using _green = paint(child.document, "rgb(0 255 0)");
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
    const glassColour = () => {
      const canvas = child.document.querySelector<HTMLCanvasElement>(
        "[data-slot=menu-popup] > canvas",
      );
      if (!canvas || canvas.width === 0) return null;
      const scratch = document.createElement("canvas");
      scratch.width = 32;
      scratch.height = 32;
      const ctx = scratch.getContext("2d", { willReadFrequently: true });
      if (!ctx) return null;
      ctx.drawImage(canvas, 0, 0, 32, 32);
      const { data } = ctx.getImageData(0, 0, 32, 32);
      let [red, green, drawn] = [0, 0, 0];
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3]! < 128) continue;
        red += data[i]!;
        green += data[i + 1]!;
        drawn += 1;
      }
      return drawn === 0 ? null : { red: red / drawn, green: green / drawn };
    };
    await expect
      .poll(
        () => {
          const colour = glassColour();
          return colour !== null && colour.green > colour.red + 10;
        },
        { timeout: 8000 },
      )
      .toBe(true);

    child.document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await expect
      .poll(() => child.document.querySelector("[data-slot=menu-popup]"), { timeout: 8000 })
      .toBeNull();
  });

  it("grows out of the element it is anchored to, and stays plain for a virtual anchor", async () => {
    using _glass = glassEnabled();
    function Row({ virtual }: { readonly virtual: boolean }) {
      const rowRef = useRef<HTMLDivElement>(null);
      return (
        <div ref={rowRef} data-testid="row" style={{ width: 240, marginTop: 40 }}>
          <Menu>
            <MenuTrigger>More</MenuTrigger>
            <MenuPopup
              anchor={virtual ? { getBoundingClientRect: () => new DOMRect(40, 40, 0, 0) } : rowRef}
            >
              <MenuItem>Rename</MenuItem>
            </MenuPopup>
          </Menu>
        </div>
      );
    }
    {
      // router: false - nothing here navigates.
      await using screen = await render(<Row virtual={false} />, { router: false });
      await userEvent.click(screen.getByRole("button", { name: "More" }));
      await expect.element(page.getByRole("menu")).toBeVisible();
      const ghost = document.querySelector("[data-glass-ghost]")?.getBoundingClientRect();
      const row = screen.getByTestId("row").element().getBoundingClientRect();
      expect(document.querySelector("[data-glass-popup]")).not.toBeNull();
      expect(ghost && [ghost.left, ghost.top, ghost.width, ghost.height]).toEqual([
        row.left,
        row.top,
        row.width,
        row.height,
      ]);
      await userEvent.keyboard("{Escape}");
      await expect.element(page.getByRole("menu"), { timeout: 8000 }).not.toBeInTheDocument();
    }
    // router: false - nothing here navigates.
    await using screen = await render(<Row virtual />, { router: false });
    await userEvent.click(screen.getByRole("button", { name: "More" }));
    await expect.element(page.getByRole("menu")).toBeVisible();
    expect(document.querySelector("[data-glass-popup]")).toBeNull();
    expect(document.querySelector("[data-glass-ghost]")).toBeNull();
  });

  it("brings a stretching popup's search field in with its options, not before", async () => {
    using _glass = glassEnabled();
    // router: false - nothing here navigates.
    await using screen = await render(
      <Combobox items={["main", "dev"]}>
        <ComboboxTrigger>Branch</ComboboxTrigger>
        <ComboboxPopup>
          <ComboboxSearchInput placeholder="Search refs..." />
          <ComboboxList>
            {(item: string) => (
              <ComboboxItem key={item} value={item}>
                {item}
              </ComboboxItem>
            )}
          </ComboboxList>
        </ComboboxPopup>
      </Combobox>,
      { router: false },
    );
    await userEvent.click(screen.getByText("Branch"));
    const search = page.getByPlaceholder("Search refs...");
    await expect.element(search).toBeInTheDocument();
    const opacityOf = (element: Element) => {
      let opacity = 1;
      for (let node: Element | null = element; node; node = node.parentElement) {
        opacity *= Number(getComputedStyle(node).opacity);
      }
      return opacity;
    };
    // The glass is still a neck at the first frame: nothing of the content shows yet.
    expect(opacityOf(search.element())).toBe(0);
    await expect.poll(() => opacityOf(search.element()), { timeout: 8000 }).toBe(1);
  });

  it("brings a popover above its trigger up out of the trigger, never past its place", async () => {
    using _glass = glassEnabled();
    // router: false - nothing here navigates.
    await using screen = await render(
      <div style={{ position: "fixed", bottom: 40, left: 40 }}>
        <Popover>
          <PopoverTrigger>Details</PopoverTrigger>
          <PopoverPopup side="top">Two commits ahead.</PopoverPopup>
        </Popover>
      </div>,
      { router: false },
    );
    await userEvent.click(screen.getByRole("button", { name: "Details" }));
    // The kit carries a morphing popover off its place and lets it settle: towards the trigger.
    let highest = Infinity;
    let carried = false;
    await expect
      .poll(
        () => {
          const list = document.querySelector("[data-slot=popover-viewport]");
          const y = list
            ? Number.parseFloat(getComputedStyle(list).translate.split(" ")[1] ?? "0")
            : 0;
          if (Number.isFinite(y)) highest = Math.min(highest, y);
          carried ||= y > 5;
          return carried && Math.abs(y) < 0.1;
        },
        { timeout: 8000, interval: 16 },
      )
      .toBe(true);
    expect(highest).toBeGreaterThanOrEqual(-1);
  });
});

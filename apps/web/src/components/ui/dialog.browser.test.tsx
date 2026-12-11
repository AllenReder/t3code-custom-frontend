import "~/index.css";
import { useState } from "react";
import { describe, expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { requestConfirmDialog, resetConfirmDialogForTests } from "~/confirmDialog";
import { act, render } from "../../../test/render";
import { ConfirmDialogHost } from "../ConfirmDialogHost";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogFooter,
  AlertDialogPopup,
  AlertDialogTitle,
} from "./alert-dialog";
import { Button } from "./button";
import {
  Dialog,
  DialogClose,
  DialogFooter,
  DialogPopup,
  DialogTitle,
  DialogTrigger,
} from "./dialog";

// test/browserSetup.ts turns glass off for every browser test; this one wants the kit's glass.
function glassEnabled(): Disposable {
  const root = document.documentElement;
  const wasDisabled = root.hasAttribute("data-glass-disabled");
  root.toggleAttribute("data-glass-disabled", false);
  return { [Symbol.dispose]: () => root.toggleAttribute("data-glass-disabled", wasDisabled) };
}

describe("dialog initial focus", () => {
  it.each([
    {
      label: "destructive opt-in",
      options: { variant: "destructive", initialFocus: "confirm" },
      focused: "Cancel",
      confirmed: false,
    },
    { label: "opt-in", options: { initialFocus: "confirm" }, focused: "Confirm", confirmed: true },
  ] as const)(
    "focuses $focused for a $label confirmation",
    async ({ options, focused, confirmed }) => {
      resetConfirmDialogForTests();
      await using _screen = await render(<ConfirmDialogHost />);
      let confirmation: Promise<boolean> | undefined;
      await act(() => {
        confirmation = requestConfirmDialog("Continue?", options);
      });

      await expect.element(page.getByRole("button", { name: focused, exact: true })).toHaveFocus();
      await userEvent.keyboard("{Enter}");
      await expect(confirmation).resolves.toBe(confirmed);
    },
  );
});

function ConfirmDelete() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)}>
        Delete
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogPopup>
          <AlertDialogTitle>Sure?</AlertDialogTitle>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" />}>Keep</AlertDialogClose>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </>
  );
}

describe("dialogs drawn as kit glass", () => {
  it("keeps the focus trap, Esc order, nesting and focus return", async () => {
    using _glass = glassEnabled();
    await using _screen = await render(
      <Dialog>
        <DialogTrigger render={<Button />}>Open dialog</DialogTrigger>
        <DialogPopup>
          <DialogTitle>Outer</DialogTitle>
          <DialogFooter>
            <ConfirmDelete />
            <DialogClose render={<Button />}>Done</DialogClose>
          </DialogFooter>
        </DialogPopup>
      </Dialog>,
      { router: false },
    );
    const open = page.getByRole("button", { name: "Open dialog" });
    await userEvent.click(open);
    const outer = page.getByRole("dialog", { name: "Outer" });
    await expect.element(outer, { timeout: 10_000 }).toHaveAttribute("data-glass-ready", "");

    // Tab cannot leave the dialog.
    for (let i = 0; i < 6; i += 1) {
      await userEvent.tab();
      expect(outer.element().contains(document.activeElement)).toBe(true);
    }

    await userEvent.click(page.getByRole("button", { name: "Delete" }));
    const inner = page.getByRole("alertdialog", { name: "Sure?" });
    await expect.element(inner).toBeVisible();
    await expect.element(inner).toHaveAttribute("data-glass-host", "");

    // Esc closes the topmost layer only, and focus goes back to what opened it.
    await userEvent.keyboard("{Escape}");
    await expect.element(inner).not.toBeInTheDocument();
    await expect.element(outer).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Delete" })).toHaveFocus();

    await userEvent.keyboard("{Escape}");
    await expect.element(outer).not.toBeInTheDocument();
    await expect.element(open).toHaveFocus();
  });
});

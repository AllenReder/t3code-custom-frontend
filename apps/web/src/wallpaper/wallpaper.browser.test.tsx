import "~/index.css";

import { expect, it, vi } from "vite-plus/test";

import { fakeTimers, render } from "../../test/render";
import { drawDom } from "../components/liquid-glass/dom-snapshot";
import { AppWallpaper } from "./AppWallpaper";
import {
  importWallpaperImage,
  NO_WALLPAPER,
  readWallpaper,
  updateWallpaperImage,
  WALLPAPER_STORAGE_KEY,
  writeWallpaper,
} from "./wallpaper";
import { putWallpaperImage, readWallpaperImage } from "./wallpaperImages";

const wallpaperElement = () => document.querySelector<HTMLElement>("[data-app-wallpaper]");

function setup(stored: unknown) {
  localStorage.setItem(
    WALLPAPER_STORAGE_KEY,
    typeof stored === "string" ? stored : JSON.stringify(stored),
  );
}

it("reads a stored value that fails to decode as None and paints nothing", async () => {
  for (const stored of [
    "not json",
    { _tag: "Image", imageId: "image", fit: "cover", dim: 3 },
    { _tag: "Color", color: "red" },
  ]) {
    setup(stored);
    // router: false, because the wallpaper reads no route.
    await using _screen = await render(<AppWallpaper />, { router: false });
    expect(readWallpaper()).toEqual(NO_WALLPAPER);
    expect(wallpaperElement()).toBeNull();
    expect(document.documentElement.hasAttribute("data-has-wallpaper")).toBe(false);
  }
});

it("paints a color on a fixed element that takes no pointer events", async () => {
  setup({ _tag: "Color", color: "#336699" });
  await using _screen = await render(<AppWallpaper />, { router: false });
  const element = wallpaperElement()!;
  const style = getComputedStyle(element);
  expect(style.backgroundColor).toBe("rgb(51, 102, 153)");
  expect([style.position, style.pointerEvents]).toEqual(["fixed", "none"]);
  expect(element.getAttribute("aria-hidden")).toBe("true");
  // The panes' translucent look is CSS keyed on this attribute.
  expect(document.documentElement.hasAttribute("data-has-wallpaper")).toBe(true);
});

// Clear glass refracts the kit's picture of the page, which must hold the wallpaper under the panes.
it("sits under the panes in the picture glass takes of the page", async () => {
  setup({ _tag: "Color", color: "#336699" });
  // router: false, because neither the wallpaper nor the pane reads a route.
  await using _screen = await render(
    <>
      <AppWallpaper />
      <div data-testid="pane" style={{ height: 40, backgroundColor: "rgba(255, 255, 255, 0.5)" }} />
    </>,
    { router: false },
  );
  const pane = document.querySelector("[data-testid=pane]")!.getBoundingClientRect();
  const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  drawDom(ctx, document.body, { origin: pane, region: pane });
  const [red, , blue] = ctx.getImageData(20, 20, 1, 1).data;
  // Half white over #336699, not the bare wallpaper (51, 102, 153).
  expect([red, blue]).toEqual([expect.closeTo(153, -0.5), expect.closeTo(204, -0.5)]);
});

it("paints a stored image under a dim layer, and deletes the image when the setting moves on", async () => {
  await putWallpaperImage("image", new Blob(["pixels"], { type: "image/webp" }));
  setup({ _tag: "Image", imageId: "image", fit: "contain", dim: 0.4 });
  await using _screen = await render(<AppWallpaper />, { router: false });
  await vi.waitFor(() => expect(wallpaperElement()).not.toBeNull());
  const style = getComputedStyle(wallpaperElement()!);
  expect(style.backgroundImage).toMatch(
    /^linear-gradient\(rgba\(0, 0, 0, 0\.4\), rgba\(0, 0, 0, 0\.4\)\), url\("blob:/,
  );
  expect(style.backgroundSize).toBe("auto, contain");

  writeWallpaper(NO_WALLPAPER);
  await vi.waitFor(async () => expect(await readWallpaperImage("image")).toBeUndefined());
  await vi.waitFor(() => expect(wallpaperElement()).toBeNull());
});

it("wakes the glass behind the wallpaper only once the image has decoded", async () => {
  await putWallpaperImage("image", new Blob(["pixels"], { type: "image/webp" }));
  setup({ _tag: "Image", imageId: "image", fit: "cover", dim: 0 });
  let finishDecode = () => {};
  using _decode = vi.spyOn(HTMLImageElement.prototype, "decode").mockReturnValue(
    new Promise<void>((resolve) => {
      finishDecode = resolve;
    }),
  );
  const host = document.createElement("div");
  host.setAttribute("data-glass-host", "");
  const woken = vi.fn();
  host.addEventListener("glass-measure", woken);
  document.body.append(host);
  using _timers = fakeTimers();
  try {
    await using _screen = await render(<AppWallpaper />, { router: false });
    await vi.waitFor(() => expect(wallpaperElement()).not.toBeNull());
    // Glass that took its picture now would take it without the wallpaper.
    vi.advanceTimersByTime(100);
    expect(woken).not.toHaveBeenCalled();
    finishDecode();
    await vi.waitFor(() => expect(woken).toHaveBeenCalled());
  } finally {
    host.remove();
  }
});

it("falls back to None and rewrites the setting when the stored image is gone", async () => {
  setup({ _tag: "Image", imageId: "gone", fit: "cover", dim: 0 });
  await using _screen = await render(<AppWallpaper />, { router: false });
  await vi.waitFor(() =>
    expect(localStorage.getItem(WALLPAPER_STORAGE_KEY)).toBe('{"_tag":"None"}'),
  );
  expect(wallpaperElement()).toBeNull();
});

function storedImageId() {
  const wallpaper = readWallpaper();
  if (wallpaper._tag !== "Image") throw new Error("Expected an image wallpaper.");
  return wallpaper.imageId;
}

it("imports a large picture as webp scaled to 2560 on its long edge, and replaces the previous image", async () => {
  setup(NO_WALLPAPER);
  const canvas = new OffscreenCanvas(3200, 1600);
  canvas.getContext("2d")!.fillRect(0, 0, 100, 100);
  const file = await canvas.convertToBlob({ type: "image/png" });

  await importWallpaperImage(file);
  const firstId = storedImageId();
  const stored = (await readWallpaperImage(firstId))!;
  const bitmap = await createImageBitmap(stored);
  expect([stored.type, bitmap.width, bitmap.height]).toEqual(["image/webp", 2560, 1280]);

  updateWallpaperImage({ fit: "tile", dim: 0.2 });
  await importWallpaperImage(file);
  expect(readWallpaper()).toMatchObject({ fit: "tile", dim: 0.2 });
  expect(storedImageId()).not.toBe(firstId);
  await vi.waitFor(async () => expect(await readWallpaperImage(firstId)).toBeUndefined());
  expect(await readWallpaperImage(storedImageId())).toBeDefined();
});

import "~/index.css";

import { expect, it, vi } from "vite-plus/test";

import { render } from "../../test/render";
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

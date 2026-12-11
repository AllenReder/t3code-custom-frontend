import * as Schema from "effect/Schema";
import type { CSSProperties } from "react";

import {
  readLocalStorageValue,
  useLocalStorage,
  writeLocalStorageValue,
} from "../hooks/useLocalStorage";
import { randomUUID } from "../lib/utils";
import { deleteWallpaperImage, putWallpaperImage, scaleWallpaperImage } from "./wallpaperImages";

export const WALLPAPER_STORAGE_KEY = "t3code:wallpaper";
export const MAX_WALLPAPER_DIM = 0.8;

export const WallpaperFit = Schema.Literals(["cover", "contain", "tile"]);
export type WallpaperFit = typeof WallpaperFit.Type;

/** What paints behind the app. `None` mounts nothing, so the theme's own look shows. */
export const Wallpaper = Schema.Union([
  Schema.TaggedStruct("None", {}),
  Schema.TaggedStruct("Color", { color: Schema.String.check(Schema.isPattern(/^#[0-9a-f]{6}$/i)) }),
  Schema.TaggedStruct("Image", {
    /** Keys the image bytes in IndexedDB. */
    imageId: Schema.String.check(Schema.isNonEmpty()),
    fit: WallpaperFit,
    dim: Schema.Number.check(Schema.isBetween({ minimum: 0, maximum: MAX_WALLPAPER_DIM })),
  }),
]);
export type Wallpaper = typeof Wallpaper.Type;

export const NO_WALLPAPER: Wallpaper = { _tag: "None" };

/** A stored value that fails to decode reads as `None`. */
export const readWallpaper = () =>
  readLocalStorageValue(WALLPAPER_STORAGE_KEY, NO_WALLPAPER, Wallpaper);

export const useWallpaper = () =>
  useLocalStorage(WALLPAPER_STORAGE_KEY, NO_WALLPAPER, Wallpaper)[0];

/** Writes the setting, and deletes the image it no longer names. */
export function writeWallpaper(next: Wallpaper) {
  const previous = readWallpaper();
  writeLocalStorageValue(WALLPAPER_STORAGE_KEY, next, NO_WALLPAPER, Wallpaper);
  if (previous._tag === "Image" && !(next._tag === "Image" && next.imageId === previous.imageId)) {
    deleteWallpaperImage(previous.imageId).catch((error: unknown) => {
      console.error("[WALLPAPER] Could not delete the previous image.", error);
    });
  }
}

export function updateWallpaperImage(patch: { fit?: WallpaperFit; dim?: number }) {
  const current = readWallpaper();
  if (current._tag === "Image") writeWallpaper({ ...current, ...patch });
}

/** The bytes go in first, so a setting never names an image that is not stored yet. */
export async function importWallpaperImage(file: Blob) {
  const image = await scaleWallpaperImage(file);
  const imageId = randomUUID();
  await putWallpaperImage(imageId, image);
  const current = readWallpaper();
  writeWallpaper(
    current._tag === "Image"
      ? { ...current, imageId }
      : { _tag: "Image", imageId, fit: "cover", dim: 0 },
  );
}

/** Falls back to `None` when the setting names an image whose bytes are gone. Safe to repeat. */
export function forgetMissingWallpaperImage(imageId: string) {
  const current = readWallpaper();
  if (current._tag === "Image" && current.imageId === imageId) writeWallpaper(NO_WALLPAPER);
}

// Each list is [dim layer, image layer]; the dim gradient always fills the window.
const FIT_STYLES = {
  cover: {
    backgroundSize: "auto, cover",
    backgroundRepeat: "no-repeat",
    backgroundPosition: "center",
  },
  contain: {
    backgroundSize: "auto, contain",
    backgroundRepeat: "no-repeat",
    backgroundPosition: "center",
  },
  tile: { backgroundSize: "auto", backgroundRepeat: "repeat", backgroundPosition: "0 0" },
} satisfies Record<WallpaperFit, CSSProperties>;

/** Real CSS backgrounds: the DOM snapshotter paints element backgrounds and nothing else. */
export function wallpaperStyle(
  wallpaper: Wallpaper,
  imageUrl: string | null,
): CSSProperties | null {
  switch (wallpaper._tag) {
    case "None":
      return null;
    case "Color":
      return { backgroundColor: wallpaper.color };
    case "Image": {
      if (imageUrl === null) return null;
      const dim = `rgb(0 0 0 / ${wallpaper.dim})`;
      return {
        backgroundImage: `linear-gradient(${dim}, ${dim}), url("${imageUrl}")`,
        ...FIT_STYLES[wallpaper.fit],
      };
    }
  }
}

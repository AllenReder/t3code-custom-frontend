import { useEffect, useState } from "react";

import { forgetMissingWallpaperImage } from "./wallpaper";
import { readWallpaperImage } from "./wallpaperImages";

/**
 * An object URL for the stored image, or `null` until it has loaded. The previous URL stays
 * until the next one is ready, so replacing an image does not flash an empty background.
 * An image whose bytes are gone resets the setting to `None`, on every load that finds it.
 */
export function useWallpaperImageUrl(imageId: string | null): string | null {
  const [loaded, setLoaded] = useState<string | null>(null);
  if (imageId === null && loaded !== null) setLoaded(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- reads the image from IndexedDB, an external store, and exposes it as an object URL
  useEffect(() => {
    if (imageId === null) return;
    let cancelled = false;
    readWallpaperImage(imageId).then(
      (image) => {
        if (cancelled) return;
        if (image === undefined) forgetMissingWallpaperImage(imageId);
        else setLoaded(URL.createObjectURL(image));
      },
      (error: unknown) => {
        // Not proof the image is gone, so the setting stays and the next load tries again.
        console.error("[WALLPAPER] Could not read the stored image.", error);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [imageId]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- revokes an object URL once the next one, or nothing, has replaced it
  useEffect(
    () => () => {
      if (loaded !== null) URL.revokeObjectURL(loaded);
    },
    [loaded],
  );

  return loaded;
}

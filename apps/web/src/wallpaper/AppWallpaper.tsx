import { useEffect } from "react";

import { refreshGlassBehind } from "~/components/liquid-glass-adapters/glassRefresh";
import { useWallpaper, wallpaperStyle } from "./wallpaper";
import { useWallpaperImageUrl } from "./useWallpaperImageUrl";

/**
 * The app background, mounted once at the root. `None` renders nothing, so the theme's own look,
 * including a published theme's background image, stays as it is.
 */
export function AppWallpaper() {
  const wallpaper = useWallpaper();
  const imageUrl = useWallpaperImageUrl(wallpaper._tag === "Image" ? wallpaper.imageId : null);
  const style = wallpaperStyle(wallpaper, imageUrl);
  const paintKey = JSON.stringify(style);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Glass keeps a picture of what is behind it; a new background has to reach that picture once it has painted.
  useEffect(() => {
    const frame = requestAnimationFrame(() => refreshGlassBehind());
    return () => cancelAnimationFrame(frame);
  }, [
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- A new background, whatever it is, has to reach every glass.
    paintKey,
  ]);
  if (style === null) return null;
  return (
    <div
      data-app-wallpaper=""
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10"
      style={style}
    />
  );
}

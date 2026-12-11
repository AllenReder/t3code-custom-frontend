import { useEffect, useLayoutEffect } from "react";

import { refreshGlassBehind } from "~/components/liquid-glass-adapters/glassRefresh";
import { useWallpaper, wallpaperStyle } from "./wallpaper";
import { useWallpaperImageUrl } from "./useWallpaperImageUrl";

/**
 * The app background, mounted once at the root. `None` renders nothing, so the theme's own look,
 * including a published theme's background image, stays as it is. While one shows, `<html>` carries
 * `data-has-wallpaper` and the base panes let it through (index.css).
 */
export function AppWallpaper() {
  const wallpaper = useWallpaper();
  const imageUrl = useWallpaperImageUrl(wallpaper._tag === "Image" ? wallpaper.imageId : null);
  const style = wallpaperStyle(wallpaper, imageUrl);
  const paintKey = JSON.stringify(style);
  const showing = style !== null;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The panes' translucent look is pure CSS keyed on this root attribute; it has to land in the commit that adds the wallpaper.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.toggleAttribute("data-has-wallpaper", showing);
    return () => root.removeAttribute("data-has-wallpaper");
  }, [showing]);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Glass keeps a picture of what is behind it; a new background has to reach that picture once it has painted.
  useEffect(() => {
    // An image still being read has not changed what is behind the glass.
    if (wallpaper._tag === "Image" && imageUrl === null) return;
    let cancelled = false;
    let frame = 0;
    const wake = () => {
      if (cancelled) return;
      frame = requestAnimationFrame(() => refreshGlassBehind());
    };
    if (imageUrl === null) wake();
    else {
      // A picture taken before the image has decoded is taken without it, and clear glass keeps it.
      const image = new Image();
      image.src = imageUrl;
      image.decode().then(wake, wake);
    }
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [
    wallpaper._tag,
    imageUrl,
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- A new background, whatever it is, has to reach every glass.
    paintKey,
  ]);
  if (style === null) return null;
  return (
    <div
      data-app-wallpaper={wallpaper._tag === "Image" ? "image" : "color"}
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10"
      style={style}
    />
  );
}

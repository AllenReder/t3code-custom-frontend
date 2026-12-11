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

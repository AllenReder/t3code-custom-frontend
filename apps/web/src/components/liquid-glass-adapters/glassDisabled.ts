/**
 * Marks `<html>` with `data-glass-disabled` while the user prefers reduced transparency. The kit's
 * WebGL entry points read it and fall back to their CSS look. (`data-glass-off` is the kit's own
 * mark on a single popup.)
 */
export function syncGlassDisabledAttribute(): () => void {
  const query = window.matchMedia("(prefers-reduced-transparency: reduce)");
  const root = document.documentElement;
  const update = () => root.toggleAttribute("data-glass-disabled", query.matches);
  update();
  query.addEventListener("change", update);
  return () => query.removeEventListener("change", update);
}

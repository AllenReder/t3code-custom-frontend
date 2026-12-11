/**
 * Clear glass keeps a picture of the page behind it and takes a new one only when something wakes
 * it. A change behind every pane at once (the app background) wakes them all through the kit's own
 * `glass-measure` signal.
 */
export function refreshGlassBehind(root: ParentNode = document) {
  for (const host of root.querySelectorAll("[data-glass-host]")) {
    host.dispatchEvent(new Event("glass-measure"));
  }
}

import * as Schema from "effect/Schema";

import {
  readLocalStorageValue,
  subscribeLocalStorageKey,
  useLocalStorage,
  writeLocalStorageValue,
} from "./hooks/useLocalStorage";

// The image lives in IndexedDB (too large for localStorage). localStorage holds its revision,
// which says whether there is one and tells every tab to load it again when it changes.
const DATABASE_NAME = "t3code:wallpaper";
const STORE_NAME = "images";
const IMAGE_KEY = "wallpaper";
const REVISION_KEY = "t3code:wallpaper-revision";

const RevisionSchema = Schema.NullOr(Schema.Number);
const NumberSchema = Schema.Number;

export const WALLPAPER_MAX_BYTES = 16 * 1024 * 1024;

/**
 * The sliders under the wallpaper: dim and blur cover the whole window, chat ones the
 * conversation, sidebar blur the left sidebar, chat headers and right panel.
 */
export const WALLPAPER_LOOK = {
  dim: { key: "t3code:wallpaper-dim", max: 90, fallback: 20, unit: "%" },
  blur: { key: "t3code:wallpaper-blur", max: 40, fallback: 0, unit: "px" },
  chatBlur: { key: "t3code:wallpaper-chat-blur", max: 40, fallback: 24, unit: "px" },
  chatTint: { key: "t3code:wallpaper-chat-tint", max: 90, fallback: 60, unit: "%" },
  sidebarBlur: { key: "t3code:wallpaper-sidebar-blur", max: 40, fallback: 8, unit: "px" },
} as const;
export type WallpaperLook = keyof typeof WALLPAPER_LOOK;

/** Where the chat backdrop's blur and tint go: a band behind the conversation, or a card per turn. */
export type ChatSurface = "lane" | "turn";
export const DEFAULT_CHAT_SURFACE: ChatSurface = "turn";
const CHAT_SURFACE_KEY = "t3code:wallpaper-chat-surface";
const ChatSurfaceSchema = Schema.Literals(["lane", "turn"]);

export function useChatSurface() {
  return useLocalStorage(CHAT_SURFACE_KEY, DEFAULT_CHAT_SURFACE, ChatSurfaceSchema);
}

const PANEL_READABILITY_KEY = "t3code:wallpaper-panel-readability";
const PanelReadabilitySchema = Schema.Literals(["clear", "balanced", "high"]);
export type PanelReadability = typeof PanelReadabilitySchema.Type;
export const DEFAULT_PANEL_READABILITY: PanelReadability = "high";

export function usePanelReadability() {
  return useLocalStorage(PANEL_READABILITY_KEY, DEFAULT_PANEL_READABILITY, PanelReadabilitySchema);
}

function withStore<A>(
  mode: IDBTransactionMode,
  use: (store: IDBObjectStore) => IDBRequest<A> | void,
): Promise<A | undefined> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DATABASE_NAME, 1);
    open.addEventListener("upgradeneeded", () => open.result.createObjectStore(STORE_NAME));
    open.addEventListener("error", () => reject(open.error));
    open.addEventListener("success", () => {
      const db = open.result;
      const transaction = db.transaction(STORE_NAME, mode);
      const request = use(transaction.objectStore(STORE_NAME));
      transaction.addEventListener("complete", () => {
        db.close();
        resolve(request?.result);
      });
      transaction.addEventListener("abort", () => {
        db.close();
        reject(transaction.error);
      });
    });
  });
}

const clampLook = (name: WallpaperLook, value: number) => {
  const { max, fallback } = WALLPAPER_LOOK[name];
  return Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : fallback;
};

const readLook = (name: WallpaperLook) =>
  clampLook(
    name,
    readLocalStorageValue(WALLPAPER_LOOK[name].key, WALLPAPER_LOOK[name].fallback, NumberSchema),
  );

export function useWallpaperRevision() {
  return useLocalStorage(REVISION_KEY, null, RevisionSchema)[0];
}

export function useWallpaperLook(name: WallpaperLook) {
  const { key, fallback } = WALLPAPER_LOOK[name];
  const [value, setValue] = useLocalStorage(key, fallback, NumberSchema);
  return [clampLook(name, value), setValue] as const;
}

/** Saves `image` as the wallpaper, or removes it with `null`. */
export async function setWallpaper(image: Blob | null) {
  if (image === null) await withStore("readwrite", (store) => store.delete(IMAGE_KEY));
  else await withStore("readwrite", (store) => store.put(image, IMAGE_KEY));
  writeLocalStorageValue(REVISION_KEY, image === null ? null : Date.now(), null, RevisionSchema);
}

/**
 * Shows the stored wallpaper behind the whole window and keeps it in step with the settings.
 * A real element rather than a pseudo-element, with its blur as a backdrop filter: liquid glass
 * paints the page again to bend it, and it can paint those but not `filter` or `::before`.
 */
export function startWallpaper() {
  const root = document.documentElement;
  const layer = document.createElement("div");
  layer.dataset.appWallpaper = "";
  layer.setAttribute("aria-hidden", "true");
  layer.append(document.createElement("div"));
  let objectUrl: string | null = null;
  let loading = 0;

  const show = (url: string | null) => {
    if (objectUrl !== null) URL.revokeObjectURL(objectUrl);
    objectUrl = url;
    if (url === null) {
      layer.remove();
      delete root.dataset.wallpaper;
      root.style.removeProperty("--app-wallpaper");
      return;
    }
    root.style.setProperty("--app-wallpaper", `url("${url}")`);
    root.dataset.wallpaper = "";
    if (!layer.isConnected) document.body.prepend(layer);
  };

  const loadImage = async () => {
    const attempt = ++loading;
    const revision = readLocalStorageValue(REVISION_KEY, null, RevisionSchema);
    const image =
      revision === null
        ? undefined
        : await withStore<Blob>("readonly", (store) => store.get(IMAGE_KEY)).catch(() => undefined);
    if (attempt !== loading) return;
    show(image instanceof Blob ? URL.createObjectURL(image) : null);
  };

  const applyLook = () => {
    const blur = readLook("blur");
    // The chat backdrop blurs what the wallpaper already blurred, and Gaussian blurs add in
    // quadrature: it adds only what reaches the chat blur, so its faded sides meet the wallpaper.
    // It adds it in two layers, a light one fading in first, so the sides blur progressively.
    const chatBlur = Math.sqrt(Math.max(0, readLook("chatBlur") ** 2 - blur ** 2));
    const soft = chatBlur * 0.3;
    const filter = (px: number) => (px > 0 ? `blur(${Math.round(px * 10) / 10}px)` : "none");
    root.style.setProperty("--app-wallpaper-dim", `${readLook("dim")}%`);
    root.style.setProperty("--app-wallpaper-filter", filter(blur));
    root.style.setProperty("--app-wallpaper-chat-soft-filter", filter(soft));
    root.style.setProperty(
      "--app-wallpaper-chat-filter",
      filter(Math.sqrt(chatBlur ** 2 - soft ** 2)),
    );
    root.style.setProperty("--app-wallpaper-chat-tint", `${readLook("chatTint")}%`);
    const headerBlur = Math.max(blur, readLook("sidebarBlur"));
    root.style.setProperty("--app-wallpaper-header-blur", `${headerBlur}px`);
    const sidebarBlur = Math.sqrt(headerBlur ** 2 - blur ** 2);
    root.style.setProperty("--app-wallpaper-sidebar-filter", filter(sidebarBlur));
    root.toggleAttribute("data-wallpaper-sidebar", sidebarBlur > 0);
    root.style.setProperty("--app-wallpaper-chat-card-filter", filter(chatBlur));
    root.style.setProperty("--app-wallpaper-actions-filter", filter(Math.min(chatBlur, 5)));
    root.dataset.chatSurface = readLocalStorageValue(
      CHAT_SURFACE_KEY,
      DEFAULT_CHAT_SURFACE,
      ChatSurfaceSchema,
    );
    root.dataset.panelReadability = readLocalStorageValue(
      PANEL_READABILITY_KEY,
      DEFAULT_PANEL_READABILITY,
      PanelReadabilitySchema,
    );
    // A layer that would change nothing is not drawn: liquid glass repaints each one it meets.
    root.dataset.wallpaperChat = chatBlur > 0 ? "blur" : readLook("chatTint") > 0 ? "tint" : "off";
  };

  applyLook();
  void loadImage();
  const stops = [
    subscribeLocalStorageKey(REVISION_KEY, () => void loadImage()),
    ...Object.values(WALLPAPER_LOOK).map(({ key }) => subscribeLocalStorageKey(key, applyLook)),
    subscribeLocalStorageKey(CHAT_SURFACE_KEY, applyLook),
    subscribeLocalStorageKey(PANEL_READABILITY_KEY, applyLook),
  ];
  return () => {
    for (const stop of stops) stop();
    show(null);
  };
}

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
const DIM_KEY = "t3code:wallpaper-dim";
const BLUR_KEY = "t3code:wallpaper-blur";

const RevisionSchema = Schema.NullOr(Schema.Number);
const NumberSchema = Schema.Number;

export const WALLPAPER_MAX_BYTES = 16 * 1024 * 1024;
export const MAX_WALLPAPER_DIM = 90;
export const DEFAULT_WALLPAPER_DIM = 40;
export const MAX_WALLPAPER_BLUR = 40;
export const DEFAULT_WALLPAPER_BLUR = 0;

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

const clampNumber = (value: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : fallback;

export function useWallpaperRevision() {
  return useLocalStorage(REVISION_KEY, null, RevisionSchema)[0];
}

export function useWallpaperDim() {
  const [dim, setDim] = useLocalStorage(DIM_KEY, DEFAULT_WALLPAPER_DIM, NumberSchema);
  return [clampNumber(dim, MAX_WALLPAPER_DIM, DEFAULT_WALLPAPER_DIM), setDim] as const;
}

export function useWallpaperBlur() {
  const [blur, setBlur] = useLocalStorage(BLUR_KEY, DEFAULT_WALLPAPER_BLUR, NumberSchema);
  return [clampNumber(blur, MAX_WALLPAPER_BLUR, DEFAULT_WALLPAPER_BLUR), setBlur] as const;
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
    const dim = clampNumber(
      readLocalStorageValue(DIM_KEY, DEFAULT_WALLPAPER_DIM, NumberSchema),
      MAX_WALLPAPER_DIM,
      DEFAULT_WALLPAPER_DIM,
    );
    const blur = clampNumber(
      readLocalStorageValue(BLUR_KEY, DEFAULT_WALLPAPER_BLUR, NumberSchema),
      MAX_WALLPAPER_BLUR,
      DEFAULT_WALLPAPER_BLUR,
    );
    root.style.setProperty("--app-wallpaper-dim", `${dim}%`);
    root.style.setProperty("--app-wallpaper-filter", blur > 0 ? `blur(${blur}px)` : "none");
  };

  applyLook();
  void loadImage();
  const stops = [
    subscribeLocalStorageKey(REVISION_KEY, () => void loadImage()),
    subscribeLocalStorageKey(DIM_KEY, applyLook),
    subscribeLocalStorageKey(BLUR_KEY, applyLook),
  ];
  return () => {
    for (const stop of stops) stop();
    show(null);
  };
}

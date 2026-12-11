const DATABASE_NAME = "t3code-wallpaper";
const STORE_NAME = "images";

/** The DOM snapshotter repaints this image into a canvas on every refresh, so size matters. */
export const WALLPAPER_MAX_EDGE = 2560;
const ENCODE_QUALITY = 0.9;

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// One short-lived connection per call: the store is touched on load and on a settings change,
// so there is no shared handle to keep valid across tabs and upgrades.
function withStore<T>(mode: IDBTransactionMode, use: (store: IDBObjectStore) => IDBRequest<T>) {
  return openDatabase().then(
    (database) =>
      new Promise<T>((resolve, reject) => {
        const transaction = database.transaction(STORE_NAME, mode);
        const request = use(transaction.objectStore(STORE_NAME));
        transaction.oncomplete = () => {
          database.close();
          resolve(request.result);
        };
        transaction.onabort = () => {
          database.close();
          reject(transaction.error);
        };
      }),
  );
}

export function putWallpaperImage(imageId: string, image: Blob) {
  return withStore("readwrite", (store) => store.put(image, imageId));
}

/** Resolves `undefined` for an image that is not there. Rejects when the store cannot be read. */
export function readWallpaperImage(imageId: string): Promise<Blob | undefined> {
  return withStore<unknown>("readonly", (store) => store.get(imageId)).then((stored) =>
    stored instanceof Blob ? stored : undefined,
  );
}

export function deleteWallpaperImage(imageId: string) {
  return withStore("readwrite", (store) => store.delete(imageId));
}

/** Decodes `file` and re-encodes it as webp, or jpeg where the browser cannot encode webp. */
export async function scaleWallpaperImage(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, WALLPAPER_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(bitmap.width * scale)),
    Math.max(1, Math.round(bitmap.height * scale)),
  );
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("A 2D canvas is unavailable.");
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const webp = await canvas.convertToBlob({ type: "image/webp", quality: ENCODE_QUALITY });
  // A browser that cannot encode webp answers with png, which is far too large for a wallpaper.
  return webp.type === "image/webp"
    ? webp
    : canvas.convertToBlob({ type: "image/jpeg", quality: ENCODE_QUALITY });
}

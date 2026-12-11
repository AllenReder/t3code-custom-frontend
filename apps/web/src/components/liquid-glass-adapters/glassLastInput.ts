const installed = new WeakMap<Document, () => void>();
const lastInputWasKey = new WeakMap<Document, boolean>();

/**
 * Whether the last press in this document was a key. A popup mounts as it opens, after the key or
 * the pointer that opened it, so the kit cannot see which one it was (it opens at once for a key).
 */
export function lastInputWasKeyboard(doc: Document): boolean {
  return lastInputWasKey.get(doc) === true;
}

/** Listens once for the whole document, so no popup wires a ref. Returns the uninstall. */
export function installGlassLastInput(doc: Document): () => void {
  const existing = installed.get(doc);
  if (existing) return existing;
  const onKey = () => lastInputWasKey.set(doc, true);
  const onPointer = () => lastInputWasKey.set(doc, false);
  doc.addEventListener("keydown", onKey, true);
  doc.addEventListener("pointerdown", onPointer, true);
  const uninstall = () => {
    doc.removeEventListener("keydown", onKey, true);
    doc.removeEventListener("pointerdown", onPointer, true);
    installed.delete(doc);
  };
  installed.set(doc, uninstall);
  return uninstall;
}

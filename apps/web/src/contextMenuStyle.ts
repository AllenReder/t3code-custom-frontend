import * as Schema from "effect/Schema";

import { readLocalStorageValue, useLocalStorage } from "./hooks/useLocalStorage";

const CONTEXT_MENU_STYLE_STORAGE_KEY = "t3code:context-menu-style";
const ContextMenuStyleSchema = Schema.Literals(["native", "t3code"]);
export const DEFAULT_CONTEXT_MENU_STYLE: typeof ContextMenuStyleSchema.Type = "native";

export function useContextMenuStyleSetting() {
  return useLocalStorage(
    CONTEXT_MENU_STYLE_STORAGE_KEY,
    DEFAULT_CONTEXT_MENU_STYLE,
    ContextMenuStyleSchema,
  );
}

export function prefersNativeContextMenu(): boolean {
  return (
    readLocalStorageValue(
      CONTEXT_MENU_STYLE_STORAGE_KEY,
      DEFAULT_CONTEXT_MENU_STYLE,
      ContextMenuStyleSchema,
    ) === "native"
  );
}

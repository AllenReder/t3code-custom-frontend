import { createContext, use } from "react";

const GlassControls = createContext(false);

function useGlassControls() {
  return use(GlassControls);
}

export { GlassControls, useGlassControls };

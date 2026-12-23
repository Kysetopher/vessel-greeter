// @chris/brand is the brand repo (the Vessel logo), resolved by vite.config.ts (BRAND_DIR); only what this app uses is typed here.
declare module "@chris/brand" {
  import type { ComponentType, SVGProps } from "react";
  export const VesselAnimation: ComponentType<SVGProps<SVGSVGElement> & { state?: "default" | "pyramid-eye-open" }>;
}

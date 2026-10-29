import { createContext, useContext } from "react";
import { LayoutSegment } from "../types";

export const LayoutSegmentContext = createContext<LayoutSegment | undefined>(
  undefined
);

export function useLayoutSegment(): LayoutSegment | undefined {
  return useContext(LayoutSegmentContext);
}
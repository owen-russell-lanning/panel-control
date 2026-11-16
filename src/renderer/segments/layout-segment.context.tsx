import { createContext, useContext } from "react";
import { LayoutSegment } from "../../shared/types";

export const LayoutSegmentContext = createContext<LayoutSegment | undefined>(
  undefined
);

export const LayoutSegmentEditingContext = createContext(false);

export function useLayoutSegment(): LayoutSegment | undefined {
  return useContext(LayoutSegmentContext);
}

export function useLayoutSegmentEditing(): boolean {
  return useContext(LayoutSegmentEditingContext);
}

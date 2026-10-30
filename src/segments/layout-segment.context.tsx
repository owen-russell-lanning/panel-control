import { createContext, useContext } from "react";
import { LayoutSegment } from "../types";

export const LayoutSegmentContext = createContext<LayoutSegment | undefined>(
  undefined
);

export const LayoutSegmentEditActionContext = createContext<
  ((segment: LayoutSegment) => void) | undefined
>(undefined);

export function useLayoutSegment(): LayoutSegment | undefined {
  return useContext(LayoutSegmentContext);
}

export function useLayoutSegmentEditAction():
  | ((segment: LayoutSegment) => void)
  | undefined {
  return useContext(LayoutSegmentEditActionContext);
}
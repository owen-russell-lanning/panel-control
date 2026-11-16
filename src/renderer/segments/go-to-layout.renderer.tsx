import React from "react";
import { ChevronRight } from "react-bootstrap-icons";
import { ActionButton } from "../components/ActionButton";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { showLayout } from "../store";
import {
  useLayoutSegment,
  useLayoutSegmentEditing,
} from "./layout-segment.context";

export function GoToLayoutRenderer(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const segment = useLayoutSegment();
  const isEditing = useLayoutSegmentEditing();
  const layout = useAppSelector((state) =>
    state.layouts.layouts.find((candidate) => candidate.id === segment?.layoutId)
  );

  return (
    <ActionButton
      label={segment?.label || layout?.name || "Select a layout"}
      icon={ChevronRight}
      disabled={!layout && !isEditing}
      onClick={() => {
        if (isEditing || !segment || !layout) {
          return;
        }
        dispatch(showLayout(layout.id));
      }}
    />
  );
}

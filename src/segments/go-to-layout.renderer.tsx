import React from "react";
import { ChevronRight } from "react-bootstrap-icons";
import { ActionButton } from "../components/ActionButton";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { showLayout } from "../store";
import {
  useLayoutSegment,
  useLayoutSegmentEditAction,
} from "./layout-segment.context";

export function GoToLayoutRenderer(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const segment = useLayoutSegment();
  const editAction = useLayoutSegmentEditAction();
  const layout = useAppSelector((state) =>
    state.layouts.layouts.find((candidate) => candidate.id === segment?.layoutId)
  );

  return (
    <ActionButton
      label={segment?.label || layout?.name || "Select a layout"}
      icon={ChevronRight}
      disabled={!layout && !editAction}
      onClick={() => {
        if (!segment || !layout) {
          return;
        }
        if (editAction) {
          editAction(segment);
          return;
        }
        dispatch(showLayout(layout.id));
      }}
    />
  );
}

import React from "react";
import { ChevronRight } from "react-bootstrap-icons";
import { ActionButton } from "../components/ActionButton";
import { openStaticPage } from "../store";
import { useAppDispatch } from "../store/hooks";
import { StaticPageId } from "../../shared/types";
import { useLayoutSegmentEditing } from "./layout-segment.context";

export function VolumeMixerAction(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const isEditing = useLayoutSegmentEditing();
  return (
    <ActionButton
      label="Volume mixer"
      icon={ChevronRight}
      disabled={isEditing}
      onClick={() => dispatch(openStaticPage(StaticPageId.VolumeMixer))}
    />
  );
}

import React from "react";
import { Cpu } from "react-bootstrap-icons";
import { useAppSelector } from "../../store/hooks";
import { getLayoutBackgroundStyle } from "../../../shared/utils/layout-background.util";

interface Props {
  opacity: number;
  outlineThickness?: number;
}

export function SegmentBackgroundPreview({ opacity, outlineThickness = 0 }: Props): React.JSX.Element {
  const useDesktopBackground = useAppSelector(
    (state) => state.settings.settings.theme?.useDesktopBackground
  );
  const desktopBackground = useAppSelector(
    (state) => state.ui.desktopBackground
  );
  const themeBackground = useAppSelector((state) => state.ui.themeBackground);
  const backgroundStyle: React.CSSProperties =
    getLayoutBackgroundStyle(
      undefined,
      useDesktopBackground,
      desktopBackground,
      undefined,
      themeBackground
    ) ?? { backgroundColor: "var(--bs-body-bg)" };

  return (
    <>
      <span className="side-preview-title">Segment preview</span>
      <div
        className="segment-background-preview-stage"
        style={backgroundStyle}
      >
        <div
          className="layout-grid-segment settings-panel segment-background-preview-card"
          style={
            {
              "--segment-background-opacity": String(opacity / 100),
              "--segment-outline-thickness": `${outlineThickness}px`,
            } as React.CSSProperties
          }
        >
          <div className="d-flex align-items-center gap-2 layout-grid-segment-header">
            <Cpu size={16} className="text-body-secondary" />
            <span className="fw-medium text-body text-truncate">CPU Usage</span>
          </div>
          <div className="segment-background-preview-metric">
            <span className="segment-background-preview-value">42%</span>
            <div className="segment-background-preview-bar">
              <div
                className="segment-background-preview-bar-fill"
                style={{ width: "42%" }}
              />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

import React from "react";
import { XLg } from "react-bootstrap-icons";
import { useAppSelector } from "../store/hooks";
import { LayoutBackground } from "../../shared/types";

interface Props {
  background: LayoutBackground | undefined;
  onSelect: (background: LayoutBackground | undefined) => void;
  onClose: () => void;
}

export function LayoutBackgroundDialog({
  background,
  onSelect,
  onClose,
}: Props): React.JSX.Element {
  const currentGame = useAppSelector((state) => state.game.currentGame);
  const gameName =
    currentGame?.steamGame?.name ?? currentGame?.app?.nickname ?? currentGame?.app?.processName;

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div
        className="dialog-panel p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Change layout background"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="d-flex align-items-center justify-content-between mb-2">
          <h2 className="page-title mb-0">Change background</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <XLg size={16} />
          </button>
        </div>
        <p className="text-body-secondary mb-3">
          Choose what appears behind this layout.
        </p>
        <div className="d-flex flex-column gap-1">
          <button
            type="button"
            className={`setting-row-btn ${background === undefined ? "selected" : ""}`}
            aria-pressed={background === undefined}
            onClick={() => onSelect(undefined)}
          >
            <span>
              <span className="d-block fw-medium text-body">
                Theme background
              </span>
              <span className="small text-body-secondary">
                Uses the desktop background if enabled in Theme settings;
                otherwise no background.
              </span>
            </span>
          </button>
          <button
            type="button"
            className={`setting-row-btn ${background === "current-game" ? "selected" : ""}`}
            aria-pressed={background === "current-game"}
            onClick={() => onSelect("current-game")}
          >
            <span className="flex-grow-1">
              <span className="d-block fw-medium text-body">
                Current game art
              </span>
              <span className="small text-body-secondary">
                {gameName ?? "Uses artwork when a game is detected"}
              </span>
            </span>
          </button>
          <button
            type="button"
            className={`setting-row-btn ${background === "loading-app" ? "selected" : ""}`}
            aria-pressed={background === "loading-app"}
            onClick={() => onSelect("loading-app")}
          >
            <span className="flex-grow-1">
              <span className="d-block fw-medium text-body">
                Loading screen
              </span>
              <span className="small text-body-secondary">
                Completely black screen when a game is running
              </span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

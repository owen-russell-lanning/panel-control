import React from "react";
import { VolumeDownFill, VolumeUpFill } from "react-bootstrap-icons";
import { useMasterVolume } from "./use-master-volume";

export function MasterVolumeWidget(): React.JSX.Element {
  const {
    volume,
    errorMessage,
    isEditing,
    isAdjusting,
    handleChange,
    commitPendingValue,
  } = useMasterVolume();

  return (
    <div className="master-volume-widget" title={errorMessage}>
      <div className="master-volume-heading">
        <span className="master-volume-title">Volume</span>
        <span className="master-volume-value">
          {volume === undefined ? "--" : `${volume}%`}
        </span>
      </div>
      <div className="master-volume-control">
        <VolumeDownFill aria-hidden="true" />
        <input
          className="master-volume-slider"
          type="range"
          min={0}
          max={100}
          step={1}
          value={volume ?? 0}
          aria-label="System volume"
          aria-valuetext={volume === undefined ? "Loading" : `${volume}%`}
          disabled={volume === undefined || isEditing}
          onPointerDown={() => {
            isAdjusting.current = true;
          }}
          onPointerUp={commitPendingValue}
          onPointerCancel={commitPendingValue}
          onKeyDown={() => {
            isAdjusting.current = true;
          }}
          onKeyUp={commitPendingValue}
          onBlur={commitPendingValue}
          onChange={(event) => handleChange(Number(event.currentTarget.value))}
        />
        <VolumeUpFill aria-hidden="true" />
      </div>
      {errorMessage && (
        <span className="master-volume-error" role="status">
          Volume control unavailable
        </span>
      )}
    </div>
  );
}

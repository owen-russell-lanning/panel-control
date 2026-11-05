import React from "react";
import { VolumeDownFill, VolumeUpFill } from "react-bootstrap-icons";
import { useMasterVolume } from "./use-master-volume";

export function MasterVolumeFullBarRenderer(): React.JSX.Element {
  const {
    volume,
    errorMessage,
    isEditing,
    isAdjusting,
    handleChange,
    commitPendingValue,
  } = useMasterVolume();

  return (
    <div
      className="master-volume-full-bar"
      title={errorMessage}
      role="group"
      aria-label="Master volume"
    >
      <div
        className="master-volume-full-bar-fill"
        style={{ width: `${volume ?? 0}%` }}
        aria-hidden="true"
      />
      <div className="master-volume-full-bar-content">
        <VolumeDownFill aria-hidden="true" />
        <span className="master-volume-full-bar-label">Volume</span>
        <input
          className="master-volume-full-bar-slider"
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
        <span className="master-volume-full-bar-value">
          {volume === undefined ? "--" : `${volume}%`}
        </span>
        <VolumeUpFill aria-hidden="true" />
      </div>
    </div>
  );
}

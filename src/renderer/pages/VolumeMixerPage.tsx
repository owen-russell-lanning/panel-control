import React, { useState } from "react";
import { AudioApplication } from "../../shared/types";
import { useMasterVolume } from "../segments/use-master-volume";
import { useAudioApplications } from "../segments/use-audio-applications";
import { audioService } from "../services/audio.service";
import { useDebouncedCallback } from "../hooks/use-debounced-callback";

const VOLUME_DEBOUNCE_MS = 300;

function ApplicationVolumeSlider({
  application,
  onVolumeChange,
  onVolumeError,
}: {
  application: AudioApplication;
  onVolumeChange: (applicationId: string, volume: number) => void;
  onVolumeError: (message?: string) => void;
}): React.JSX.Element {
  const { debounced, flush } = useDebouncedCallback(
    (...args: unknown[]): void => {
      const [applicationId, volumePercent] = args as [
        string,
        number,
      ];
      void audioService
        .setAudioApplicationVolume(applicationId, volumePercent)
        .then(() => onVolumeError(undefined))
        .catch((error: unknown) =>
          onVolumeError(
            error instanceof Error ? error.message : String(error)
          )
        );
    },
    VOLUME_DEBOUNCE_MS
  );

  const handleChange = (volumePercent: number): void => {
    onVolumeChange(application.id, volumePercent);
    debounced(application.id, volumePercent);
  };

  const handleCommit = (): void => {
    flush();
  };

  return (
    <div
      className="volume-mixer-channel volume-mixer-app"
      key={application.id}
      title={application.name}
    >
      <div
        className="volume-mixer-channel-fill"
        style={{ height: `${application.volume}%` }}
        aria-hidden="true"
      />
      <div className="volume-mixer-channel-content">
        <span className="volume-mixer-channel-name">{application.name}</span>
        <span className="volume-mixer-channel-value">{application.volume}%</span>
      </div>
      <input
        className="volume-mixer-channel-slider"
        type="range"
        min={0}
        max={100}
        step={1}
        value={application.volume}
        aria-label={`${application.name} volume`}
        aria-valuetext={`${application.volume}%`}
        onPointerUp={handleCommit}
        onPointerCancel={handleCommit}
        onKeyUp={handleCommit}
        onBlur={handleCommit}
        onChange={(event) =>
          handleChange(Number(event.currentTarget.value))
        }
      />
    </div>
  );
}

export function VolumeMixerPage(): React.JSX.Element {
  const {
    volume,
    errorMessage: masterVolumeError,
    isAdjusting: isMasterAdjusting,
    handleChange: handleMasterVolumeChange,
    commitPendingValue: commitMasterVolume,
  } = useMasterVolume();

  const [applications, setApplications] = useState<AudioApplication[]>([]);
  const [applicationVolumeError, setApplicationVolumeError] =
    useState<string>();
  const { isLoading, errorMessage } = useAudioApplications({
    setApplications,
  });

  return (
    <div className="volume-mixer-page">
      <section
        className="volume-mixer-channel volume-mixer-master"
        aria-label="Master volume"
        title={masterVolumeError}
      >
        {volume !== undefined && (
          <div
            className="volume-mixer-channel-fill"
            style={{ height: `${volume}%` }}
            aria-hidden="true"
          />
        )}
        <div className="volume-mixer-channel-content">
          <span className="volume-mixer-channel-name">Master</span>
          <span className="volume-mixer-channel-value">
            {volume === undefined ? "--" : `${volume}%`}
          </span>
        </div>
        <input
          className="volume-mixer-channel-slider"
          type="range"
          min={0}
          max={100}
          step={1}
          value={volume ?? 0}
          aria-label="Master volume"
          aria-valuetext={volume === undefined ? "Loading" : `${volume}%`}
          disabled={volume === undefined}
          onPointerDown={() => {
            isMasterAdjusting.current = true;
          }}
          onPointerUp={commitMasterVolume}
          onPointerCancel={commitMasterVolume}
          onKeyDown={() => {
            isMasterAdjusting.current = true;
          }}
          onKeyUp={commitMasterVolume}
          onBlur={commitMasterVolume}
          onChange={(event) =>
            handleMasterVolumeChange(Number(event.currentTarget.value))
          }
        />
      </section>
      <div className="volume-mixer-divider" aria-hidden="true" />
      <section
        className="volume-mixer-applications"
        aria-label="Application volumes"
      >
        {isLoading ? (
          <p className="volume-mixer-empty">
            Loading active applications...
          </p>
        ) : (
          <div className="volume-mixer-app-grid">
            {applications.map((application) => (
              <ApplicationVolumeSlider
                key={application.id}
                application={application}
                onVolumeError={setApplicationVolumeError}
                onVolumeChange={(applicationId, volumePercent) => {
                  setApplications((current) =>
                    current.map((item) =>
                      item.id === applicationId
                        ? { ...item, volume: volumePercent }
                        : item
                    )
                  );
                }}
              />
            ))}
          </div>
        )}
      </section>
      {(errorMessage || applicationVolumeError || masterVolumeError) && (
        <p className="volume-mixer-error" role="alert">
          {errorMessage || applicationVolumeError || masterVolumeError}
        </p>
      )}
    </div>
  );
}

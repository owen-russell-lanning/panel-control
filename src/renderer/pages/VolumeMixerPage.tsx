import React, { useEffect, useRef, useState } from "react";
import { AudioApplication } from "../../shared/types";
import { useMasterVolume } from "../segments/use-master-volume";

export function VolumeMixerPage(): React.JSX.Element {
  const {
    volume,
    errorMessage: masterVolumeError,
    isAdjusting: isMasterAdjusting,
    handleChange: handleMasterVolumeChange,
    commitPendingValue: commitMasterVolume,
  } = useMasterVolume();
  const [applications, setApplications] = useState<AudioApplication[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string>();
  const adjustingIds = useRef(new Set<string>());

  useEffect(() => {
    if (!window.panel) {
      return;
    }
    let active = true;
    const refresh = async () => {
      try {
        const nextApplications =
          await window.panel?.system.getAudioApplications();
        if (active && nextApplications) {
          setApplications((current) => {
            const currentById = new Map(
              current.map((application) => [application.id, application])
            );
            return nextApplications.map((application) =>
              adjustingIds.current.has(application.id)
                ? currentById.get(application.id) ?? application
                : application
            );
          });
          setErrorMessage(undefined);
          setIsLoading(false);
        }
      } catch (error) {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : String(error)
          );
          setIsLoading(false);
        }
      }
    };
    void refresh();
    const interval = window.setInterval(() => void refresh(), 2500);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  const applyApplicationVolume = async (
    applicationId: string,
    volumePercent: number
  ) => {
    try {
      await window.panel?.system.setAudioApplicationVolume(
        applicationId,
        volumePercent
      );
      setErrorMessage(undefined);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    }
  };

  const handleApplicationVolumeChange = (
    application: AudioApplication,
    volumePercent: number
  ) => {
    setApplications((current) =>
      current.map((item) =>
        item.id === application.id ? { ...item, volume: volumePercent } : item
      )
    );
    void applyApplicationVolume(application.id, volumePercent);
  };

  const finishApplicationAdjustment = (applicationId: string) => {
    adjustingIds.current.delete(applicationId);
  };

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
                  <span className="volume-mixer-channel-name">
                    {application.name}
                  </span>
                  <span className="volume-mixer-channel-value">
                    {application.volume}%
                  </span>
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
                  onPointerDown={() => adjustingIds.current.add(application.id)}
                  onPointerUp={() =>
                    finishApplicationAdjustment(application.id)
                  }
                  onPointerCancel={() =>
                    finishApplicationAdjustment(application.id)
                  }
                  onKeyDown={() => adjustingIds.current.add(application.id)}
                  onKeyUp={() => finishApplicationAdjustment(application.id)}
                  onBlur={() => finishApplicationAdjustment(application.id)}
                  onChange={(event) =>
                    handleApplicationVolumeChange(
                      application,
                      Number(event.currentTarget.value)
                    )
                  }
                />
              </div>
            ))}
          </div>
        )}
      </section>
      {(errorMessage || masterVolumeError) && (
        <p className="volume-mixer-error" role="alert">
          {errorMessage || masterVolumeError}
        </p>
      )}
    </div>
  );
}

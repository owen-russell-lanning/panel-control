import React, { useEffect, useRef, useState } from "react";
import { AudioApplication } from "../types";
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
  const pendingVolumes = useRef(new Map<string, number>());
  const debounceTimers = useRef(new Map<string, number>());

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
      for (const timer of debounceTimers.current.values()) {
        window.clearTimeout(timer);
      }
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
    pendingVolumes.current.set(application.id, volumePercent);
    setApplications((current) =>
      current.map((item) =>
        item.id === application.id ? { ...item, volume: volumePercent } : item
      )
    );
    const previousTimer = debounceTimers.current.get(application.id);
    if (previousTimer !== undefined) {
      window.clearTimeout(previousTimer);
    }
    debounceTimers.current.set(
      application.id,
      window.setTimeout(() => {
        const pending = pendingVolumes.current.get(application.id);
        if (pending !== undefined) {
          void applyApplicationVolume(application.id, pending);
          pendingVolumes.current.delete(application.id);
        }
        debounceTimers.current.delete(application.id);
      }, 120)
    );
  };

  const finishApplicationAdjustment = (applicationId: string) => {
    adjustingIds.current.delete(applicationId);
    const timer = debounceTimers.current.get(applicationId);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      debounceTimers.current.delete(applicationId);
    }
    const pending = pendingVolumes.current.get(applicationId);
    if (pending !== undefined) {
      pendingVolumes.current.delete(applicationId);
      void applyApplicationVolume(applicationId, pending);
    }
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
        ) : applications.length === 0 ? (
          <p className="volume-mixer-empty">
            No applications are currently playing audio.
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

import React, { useEffect, useState } from "react";
import { Controller } from "react-bootstrap-icons";
import { InstalledSteamGame, MonitoringHelperStatus } from "../../types";

export function GameSettingsPage(): React.JSX.Element {
  const [games, setGames] = useState<InstalledSteamGame[]>([]);
  const [helperStatus, setHelperStatus] =
    useState<MonitoringHelperStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [savingAppIds, setSavingAppIds] = useState<Set<string>>(new Set());
  const [failedIconAppIds, setFailedIconAppIds] = useState<Set<string>>(
    new Set()
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!window.panel) {
      setError("Game settings are unavailable.");
      setIsLoading(false);
      return;
    }

    void Promise.all([
      window.panel.game.listSteamGames(),
      window.panel.game.getMonitoringHelperStatus(),
    ]).then(
      ([installedGames, status]) => {
        if (active) {
          setGames(installedGames);
          setHelperStatus(status);
          setIsLoading(false);
        }
      },
      (loadError: unknown) => {
        console.error("Failed to load game monitoring settings:", loadError);
        if (active) {
          setError("Could not load game monitoring settings.");
          setIsLoading(false);
        }
      }
    );

    return () => {
      active = false;
    };
  }, []);

  const setGameEnabled = async (
    game: InstalledSteamGame,
    enabled: boolean
  ) => {
    if (!window.panel) {
      setError("Game settings are unavailable.");
      return;
    }

    setError(null);
    setSavingAppIds((current) => new Set(current).add(game.appId));
    try {
      const updatedGames = await window.panel.game.setMonitoringEnabled(
        game.appId,
        enabled
      );
      setGames(updatedGames);
    } catch (saveError) {
      console.error(`Failed to update monitoring for ${game.name}:`, saveError);
      setError(`Could not save monitoring for ${game.name}.`);
    } finally {
      setSavingAppIds((current) => {
        const next = new Set(current);
        next.delete(game.appId);
        return next;
      });
    }
  };

  return (
    <div className="d-flex flex-column gap-3">
      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}
      <section className="settings-panel game-monitoring-section p-3 px-4">
        <h2 className="h6 mb-2">Monitoring tool</h2>
        {window.panel?.platform === "linux" && (
          <>
            <p className="text-body-secondary mb-3">
              MangoHud collects game telemetry with its overlay transparent.
            </p>
            {helperStatus && (
              <div
                className={`alert mb-3 ${
                  helperStatus.installed ? "alert-success" : "alert-warning"
                }`}
                role="status"
              >
                MangoHud is{" "}
                {helperStatus.installed ? "installed" : "not installed"}.
                {!helperStatus.installed &&
                  " Install MangoHud to enable game monitoring."}
              </div>
            )}
          </>
        )}
        {window.panel?.platform === "win32" && (
          <>
            <p className="text-body-secondary mb-3">
              PresentMon monitors selected games without changing Steam launch
              options.
            </p>
            {helperStatus && (
              <div
                className={`alert mb-0 ${
                  helperStatus.installed ? "alert-success" : "alert-warning"
                }`}
                role="status"
              >
                PresentMon is{" "}
                {helperStatus.installed ? "installed" : "not installed"}.
                {!helperStatus.installed &&
                  " Install PresentMon and add it to PATH or set PRESENTMON_PATH."}
              </div>
            )}
          </>
        )}
      </section>
      <section className="settings-panel game-monitoring-section p-3 px-4">
        <h2 className="h6 mb-2">Installed Steam games</h2>
        <p className="text-body-secondary mb-3">
          Choose which games should have monitoring enabled.
        </p>
        {isLoading ? (
          <p className="text-body-secondary mb-0">Loading installed games...</p>
        ) : games.length === 0 ? (
          <p className="text-body-secondary mb-0">
            No installed Steam games were found.
          </p>
        ) : (
          <div className="d-flex flex-column">
            {games.map((game) => (
              <button
                key={game.appId}
                type="button"
                className="setting-row-btn text-body"
                role="switch"
                aria-checked={game.monitoringEnabled}
                aria-label={`Monitoring for ${game.name}`}
                disabled={savingAppIds.has(game.appId)}
                onClick={() =>
                  void setGameEnabled(game, !game.monitoringEnabled)
                }
              >
                <span className="d-flex align-items-center me-3 text-start">
                  <span className="game-monitoring-icon me-3" aria-hidden="true">
                    {game.iconDataUrl &&
                    !failedIconAppIds.has(game.appId) ? (
                      <img
                        src={game.iconDataUrl}
                        alt=""
                        onError={() =>
                          setFailedIconAppIds((current) =>
                            new Set(current).add(game.appId)
                          )
                        }
                      />
                    ) : (
                      <Controller />
                    )}
                  </span>
                  <span>
                    <span className="fw-medium text-body d-block">
                      {game.name}
                    </span>
                    <small className="text-body-secondary d-block mt-1">
                      Steam App {game.appId}
                    </small>
                  </span>
                </span>
                <span
                  className="custom-switch mb-0 pointer-events-none"
                  aria-hidden="true"
                >
                  <input
                    type="checkbox"
                    checked={game.monitoringEnabled}
                    readOnly
                    tabIndex={-1}
                  />
                  <span className="custom-switch-slider" />
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

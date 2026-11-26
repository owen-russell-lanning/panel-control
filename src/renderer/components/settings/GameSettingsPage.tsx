import React, { useEffect, useRef, useState } from "react";
import { Check, Controller } from "react-bootstrap-icons";
import { InstalledSteamGame, MiscGame, MonitoringHelperStatus } from "../../../shared/types";

export function GameSettingsPage(): React.JSX.Element {
  const [games, setGames] = useState<InstalledSteamGame[]>([]);
  const [miscGames, setMiscGames] = useState<MiscGame[]>([]);
  const [helperStatus, setHelperStatus] =
    useState<MonitoringHelperStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedSteamUserId, setSelectedSteamUserId] = useState("");
  const [savingGameKeys, setSavingGameKeys] = useState<Set<string>>(new Set());
  const [savingMiscIds, setSavingMiscIds] = useState<Set<string>>(new Set());
  const [failedIconGameKeys, setFailedIconGameKeys] = useState<Set<string>>(
    new Set()
  );
  const [error, setError] = useState<string | null>(null);
  const [steamProfileDropdownOpen, setSteamProfileDropdownOpen] =
    useState(false);

  const dropdownRef = useRef<HTMLDivElement>(null);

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
      window.panel.game.listMiscGames(),
    ]).then(
      ([installedGames, status, miscGameList]) => {
        if (active) {
          setGames(installedGames);
          setHelperStatus(status);
          setMiscGames(miscGameList);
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

    const handleClickOutside = (event: MouseEvent) => {
      if (steamProfileDropdownOpen && dropdownRef.current) {
        if (!dropdownRef.current.contains(event.target as Node)) {
          setSteamProfileDropdownOpen(false);
        }
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      active = false;
      document.removeEventListener("mousedown", handleClickOutside);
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
    const gameKey = game.steamUserId
      ? `${game.steamUserId}:${game.appId}`
      : game.appId;
    setSavingGameKeys((current) => new Set(current).add(gameKey));
    try {
      const updatedGames = await window.panel.game.setMonitoringEnabled(
        game,
        enabled
      );
      setGames(updatedGames);
    } catch (saveError) {
      console.error(`Failed to update monitoring for ${game.name}:`, saveError);
      setError(`Could not save monitoring for ${game.name}.`);
    } finally {
      setSavingGameKeys((current) => {
        const next = new Set(current);
        next.delete(gameKey);
        return next;
      });
    }
  };

  const setMiscGameEnabled = async (id: string, name: string, enabled: boolean) => {
    if (!window.panel) {
      setError("Game settings are unavailable.");
      return;
    }

    setError(null);
    setSavingMiscIds((current) => new Set(current).add(id));
    try {
      const updatedMiscGames = await window.panel.game.setMiscGameMonitoringEnabled(id, enabled);
      setMiscGames(updatedMiscGames);
    } catch (saveError) {
      console.error(`Failed to update monitoring for ${name}:`, saveError);
      setError(`Could not save monitoring for ${name}.`);
    } finally {
      setSavingMiscIds((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  };

  const steamUserIds = Array.from(
    new Set(
      games.flatMap((game) => (game.steamUserId ? [game.steamUserId] : []))
    )
  ).sort();
  const steamUserNames = new Map(
    games
      .filter((game) => game.steamUserId && game.steamUserName)
      .map((game) => [game.steamUserId!, game.steamUserName!])
  );
  const steamUserAvatars = new Map(
    games
      .filter((game) => game.steamUserId && game.steamUserAvatar)
      .map((game) => [game.steamUserId!, game.steamUserAvatar!])
  );
  const activeSteamUserId = steamUserIds.includes(selectedSteamUserId)
    ? selectedSteamUserId
    : (steamUserIds[0] ?? "");
  const visibleGames = activeSteamUserId
    ? games.filter((game) => game.steamUserId === activeSteamUserId)
    : games;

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
        {steamUserIds.length > 0 && (
          <div className="mb-3">
            <label className="form-label">Steam profile</label>
            <div className="dropdown" ref={dropdownRef}>
              <button
                type="button"
                className={`btn dropdown-toggle w-100 text-start ${
                  steamProfileDropdownOpen ? "show" : ""
                }`}
                aria-expanded={steamProfileDropdownOpen}
                onClick={() => setSteamProfileDropdownOpen(!steamProfileDropdownOpen)}
              >
                <span className="">
                  {steamUserAvatars.get(activeSteamUserId) && (
                    <img
                      src={steamUserAvatars.get(activeSteamUserId)}
                      alt=""
                      className="me-2 rounded-circle border"
                      width={28}
                      height={28}
                      style={{ objectFit: "cover" }}
                    />
                  )}
                  <span className="d-none d-sm-inline">
                    {steamUserNames.get(activeSteamUserId) ?? activeSteamUserId}
                  </span>
                  <span className="d-inline d-sm-none fw-light">
                    {activeSteamUserId}
                  </span>
                  <span className="ms-auto" />
                </span>
              </button>
              <div
                className={`dropdown-menu w-auto${steamProfileDropdownOpen ? " show" : ""}`}
                style={{ minWidth: "280px" }}
              >
                {steamUserIds.map((steamUserId) => (
                  <button
                    key={steamUserId}
                    type="button"
                    className={`dropdown-item d-flex align-items-center ${
                      activeSteamUserId === steamUserId ? "active bg-primary text-white" : ""
                    }`}
                    onClick={() => {
                      setSelectedSteamUserId(steamUserId);
                      setSteamProfileDropdownOpen(false);
                    }}
                  >
                    {steamUserAvatars.get(steamUserId) && (
                      <img
                        src={steamUserAvatars.get(steamUserId)}
                        alt=""
                        className="me-2 rounded-circle border"
                        width={32}
                        height={32}
                        style={{ objectFit: "cover" }}
                      />
                    )}
                    <div className="flex-grow-1">
                      <div className="fw-medium">{steamUserNames.get(steamUserId) ?? steamUserId}</div>
                      <div className="text-truncate small text-muted">
                        {steamUserId}
                      </div>
                    </div>
                    {activeSteamUserId === steamUserId && (
                      <Check size={16} className="ms-auto" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        <h2 className="h6 mb-2">Installed Steam games</h2>
        <p className="text-body-secondary mb-3">
          Choose which games should have monitoring enabled.
        </p>
        {isLoading ? (
          <p className="text-body-secondary mb-0">Loading installed games...</p>
        ) : visibleGames.length === 0 ? (
          <p className="text-body-secondary mb-0">
            {steamUserIds.length > 0
              ? "No installed Steam games were found for this profile."
              : "No installed Steam games were found."}
          </p>
        ) : (
          <div className="d-flex flex-column">
            {visibleGames.map((game) => {
              const gameKey = game.steamUserId
                ? `${game.steamUserId}:${game.appId}`
                : game.appId;
              return (
                <button
                  key={gameKey}
                  type="button"
                  className="setting-row-btn text-body"
                  role="switch"
                  aria-checked={game.monitoringEnabled}
                  aria-label={`Monitoring for ${game.name}${
                    game.steamUserId
                      ? ` for Steam user ${game.steamUserName ?? game.steamUserId}`
                      : ""
                  }`}
                  disabled={savingGameKeys.has(gameKey)}
                  onClick={() =>
                    void setGameEnabled(game, !game.monitoringEnabled)
                  }
                >
                  <span className="d-flex align-items-center me-3 text-start">
                    <span
                      className="game-monitoring-icon me-3"
                      aria-hidden="true"
                    >
                      {game.iconDataUrl &&
                      !failedIconGameKeys.has(gameKey) ? (
                        <img
                          src={game.iconDataUrl}
                          alt=""
                          onError={() =>
                            setFailedIconGameKeys((current) =>
                              new Set(current).add(gameKey)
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
                        App {game.appId}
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
              );
            })}
          </div>
        )}
      </section>
      {miscGames.length > 0 && (
        <section className="settings-panel game-monitoring-section p-3 px-4">
          <h2 className="h6 mb-2">Other games</h2>
          <p className="text-body-secondary mb-3">
            Enable monitoring for non-Steam games. MangoHud must be running
            with logging enabled in the game process for FPS data to appear.
          </p>
          {window.panel?.platform === "linux" && helperStatus && !helperStatus.installed && (
            <div className="alert alert-warning mb-3" role="status">
              MangoHud is not installed. Install MangoHud and launch the game
              with <code>MANGOHUD=1</code> to enable FPS monitoring.
            </div>
          )}
          <div className="d-flex flex-column">
            {miscGames.map((game) => (
              <button
                key={game.id}
                type="button"
                className="setting-row-btn text-body"
                role="switch"
                aria-checked={game.monitoringEnabled}
                aria-label={`Monitoring for ${game.name}`}
                disabled={savingMiscIds.has(game.id)}
                onClick={() => void setMiscGameEnabled(game.id, game.name, !game.monitoringEnabled)}
              >
                <span className="d-flex align-items-center me-3 text-start">
                  <span className="game-monitoring-icon me-3" aria-hidden="true">
                    {game.name.toLowerCase().includes("curseforge") ? (
                      <img src="public/assets/curseforge.png" alt="" />
                    ) : game.name.toLowerCase().includes("minecraft") ? (
                      <img src="public/assets/minecraft.svg" alt="" />
                    ) : (
                      <Controller />
                    )}
                  </span>
                  <span>
                    <span className="fw-medium text-body d-block">{game.name}</span>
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
        </section>
      )}
    </div>
  );
}

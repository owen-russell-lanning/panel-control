import React, { useEffect, useRef, useState } from "react";
import { Check, Controller, PersonCircle } from "react-bootstrap-icons";
import { InstalledSteamGame, MiscGame, MonitoringHelperStatus } from "../../../shared/types";

export function GameSettingsPage(): React.JSX.Element {
  const [games, setGames] = useState<InstalledSteamGame[]>([]);
  const [miscGames, setMiscGames] = useState<MiscGame[]>([]);
  const [helperStatus, setHelperStatus] =
    useState<MonitoringHelperStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedSteamUserId, setSelectedSteamUserId] = useState("");
  const [savingGameKeys, setSavingGameKeys] = useState<Set<string>>(new Set());
  const [savingExcludedGameKeys, setSavingExcludedGameKeys] = useState<
    Set<string>
  >(new Set());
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

  const setGameExcluded = async (
    game: InstalledSteamGame,
    excluded: boolean
  ) => {
    if (!window.panel) {
      setError("Game settings are unavailable.");
      return;
    }

    setError(null);
    const gameKey = game.steamUserId
      ? `${game.steamUserId}:${game.appId}`
      : game.appId;
    setSavingExcludedGameKeys((current) => new Set(current).add(gameKey));
    try {
      const updatedGames = await window.panel.game.setExcluded(game, excluded);
      setGames(updatedGames);
    } catch (saveError) {
      console.error(`Failed to update exclusion for ${game.name}:`, saveError);
      setError(`Could not update exclusion for ${game.name}.`);
    } finally {
      setSavingExcludedGameKeys((current) => {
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
                  {steamUserAvatars.get(activeSteamUserId) ? (
                    <img
                      src={steamUserAvatars.get(activeSteamUserId)}
                      alt=""
                      className="me-2 rounded-circle border"
                      width={28}
                      height={28}
                      style={{ objectFit: "cover" }}
                    />
                  ) : (
                    <PersonCircle
                      size={28}
                      className="me-2 text-body-secondary"
                    />
                  )}
                  <span>
                    {steamUserNames.get(activeSteamUserId) ?? activeSteamUserId}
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
                    {steamUserAvatars.get(steamUserId) ? (
                      <img
                        src={steamUserAvatars.get(steamUserId)}
                        alt=""
                        className="me-2 rounded-circle border"
                        width={32}
                        height={32}
                        style={{ objectFit: "cover" }}
                      />
                    ) : (
                      <PersonCircle
                        size={32}
                        className="me-2 flex-shrink-0 text-body-secondary"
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
                <div
                  key={gameKey}
                  className="game-monitoring-row"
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
                  <div className="d-flex align-items-center gap-3">
                    {window.panel?.platform === "linux" && (
                      <div className="form-check form-switch mb-0">
                        <input
                          className="form-check-input game-monitoring-switch"
                          type="checkbox"
                          role="switch"
                          checked={game.monitoringEnabled}
                          aria-label={`MangoHud for ${game.name}`}
                          disabled={
                            !helperStatus?.installed ||
                            game.excluded ||
                            savingGameKeys.has(gameKey) ||
                            savingExcludedGameKeys.has(gameKey)
                          }
                          onChange={(event) =>
                            void setGameEnabled(
                              game,
                              event.currentTarget.checked
                            )
                          }
                        />
                      </div>
                    )}
                    {game.excluded ? (
                      <span className="badge text-bg-secondary">Excluded</span>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary"
                        aria-label={`${game.excluded ? "Include" : "Exclude"} ${game.name}`}
                        disabled={
                          savingExcludedGameKeys.has(gameKey) ||
                          savingGameKeys.has(gameKey)
                        }
                        onClick={() => void setGameExcluded(game, !game.excluded)}
                      >
                        Exclude
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

import React, { useEffect, useState } from "react";
import { Discord, Spotify } from "react-bootstrap-icons";
import { XLg } from "react-bootstrap-icons";
import steamLogo from "../../assets/steam.png";

export function IntegrationsSettingsPage(): React.JSX.Element {
  const [discordEnabled, setDiscordEnabled] = useState(false);
  const [steamEnabled, setSteamEnabled] = useState(false);
  const [spotifyEnabled, setSpotifyEnabled] = useState(false);
  const [rawgEnabled, setRawgEnabled] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>();

  useEffect(() => {
    let active = true;
    void Promise.all([
      window.panel?.discordMic.getStatus(),
      window.panel?.steam.getApiKey(),
      window.panel?.spotify.getClientId(),
      window.panel?.spotify.getClientSecret(),
      window.panel?.rawg.getApiKey(),
    ]).then(
      ([discordStatus, apiKey, clientId, clientSecret, rawgApiKey]) => {
        if (active) {
          setDiscordEnabled(Boolean(discordStatus));
          setSteamEnabled(apiKey !== null && apiKey !== undefined);
          setSpotifyEnabled(
            clientId !== null &&
            clientId !== undefined &&
            clientSecret !== null &&
            clientSecret !== undefined
          );
          setRawgEnabled(rawgApiKey !== null && rawgApiKey !== undefined);
          setIsLoading(false);
        }
      },
      (error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : String(error)
          );
          setIsLoading(false);
        }
      }
    );
    return () => {
      active = false;
    };
  }, []);

  const enableDiscord = async () => {
    setIsBusy(true);
    setErrorMessage(undefined);
    try {
      await window.panel?.discordMic.openAuthorizationDialog();
      setDiscordEnabled(await window.panel?.discordMic.getStatus() ?? false);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setIsBusy(false);
    }
  };

  const disconnectDiscord = async () => {
    setIsBusy(true);
    setErrorMessage(undefined);
    try {
      await window.panel?.discordMic.disconnect();
      setDiscordEnabled(false);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setIsBusy(false);
    }
  };

  const openSteamDialog = async () => {
    setIsBusy(true);
    setErrorMessage(undefined);
    try {
      const savedKey = await window.panel?.steam.openDialog();
      setSteamEnabled(savedKey !== null && savedKey !== undefined);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setIsBusy(false);
    }
  };

  const disableSteam = async () => {
    setIsBusy(true);
    setErrorMessage(undefined);
    try {
      const savedKey = await window.panel?.steam.setApiKey(null);
      setSteamEnabled(savedKey !== null && savedKey !== undefined);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setIsBusy(false);
    }
  };

  const openSpotifyDialog = async () => {
    setIsBusy(true);
    setErrorMessage(undefined);
    try {
      const result = await window.panel?.spotify.openDialog();
      setSpotifyEnabled(
        result !== null &&
        result !== undefined &&
        result.clientId !== null &&
        result.clientId !== undefined &&
        result.clientSecret !== null &&
        result.clientSecret !== undefined
      );
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setIsBusy(false);
    }
  };

  const disableSpotify = async () => {
    setIsBusy(true);
    setErrorMessage(undefined);
    try {
      await window.panel?.spotify.setClientId(null);
      await window.panel?.spotify.setClientSecret(null);
      const savedClientId = await window.panel?.spotify.getClientId();
      const savedClientSecret = await window.panel?.spotify.getClientSecret();
      setSpotifyEnabled(
        savedClientId !== null &&
        savedClientId !== undefined &&
        savedClientSecret !== null &&
        savedClientSecret !== undefined
      );
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setIsBusy(false);
    }
  };

  const openRawgDialog = async () => {
    setIsBusy(true);
    setErrorMessage(undefined);
    try {
      const savedKey = await window.panel?.rawg.openDialog();
      setRawgEnabled(savedKey !== null && savedKey !== undefined && savedKey !== "");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setIsBusy(false);
    }
  };

  const disableRawg = async () => {
    setIsBusy(true);
    setErrorMessage(undefined);
    try {
      await window.panel?.rawg.setApiKey(null);
      setRawgEnabled(false);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="settings-panel integrations-settings p-3 px-4">
      <div className="integration-card">
        <div className="integration-card-details">
          <div className="integration-card-icon" aria-hidden="true">
            <Discord size={22} />
          </div>
          <div className="min-w-0">
            <div className="fw-medium text-body">Discord</div>
            <small className="text-body-secondary">
              {isLoading
                ? "Checking integration status..."
                : discordEnabled
                  ? "Enabled on this device. Discord must be running to use its features."
                  : "Connect Discord to use its features in Panel Control."}
            </small>
          </div>
        </div>
        <div className="integration-status-actions">
          {discordEnabled && (
            <span className="integration-status integration-status-enabled">
              Enabled
            </span>
          )}
          {discordEnabled ? (
            <button
              type="button"
              className="page-action-btn"
              disabled={isBusy || isLoading}
              onClick={() => void disconnectDiscord()}
            >
              {isBusy ? "Disconnecting..." : "Disconnect"}
            </button>
          ) : (
            <button
              type="button"
              className="page-action-btn dialog-confirm-btn"
              disabled={isBusy || isLoading}
              onClick={() => void enableDiscord()}
            >
              {isBusy ? "Connecting..." : "Enable"}
            </button>
          )}
        </div>
      </div>

      <div className="integration-card">
        <div className="integration-card-details">
          <div className="integration-card-icon" aria-hidden="true">
            <img src={steamLogo} alt="" width={22} height={22} />
          </div>
          <div className="min-w-0">
            <div className="fw-medium text-body">Steam</div>
            <small className="text-body-secondary">
              {isLoading
                ? "Checking integration status..."
                : steamEnabled
                  ? "Steam Web API key configured. Steam user names will be looked up for game profiles."
                  : "Connect Steam to look up user names for game profiles."}
            </small>
          </div>
        </div>
        <div className="integration-status-actions">
          {steamEnabled && (
            <span className="integration-status integration-status-enabled">
              Enabled
            </span>
          )}
          {steamEnabled ? (
            <button
              type="button"
              className="page-action-btn"
              disabled={isBusy || isLoading}
              onClick={() => void disableSteam()}
            >
              {isBusy ? "Disabling..." : "Disable"}
            </button>
          ) : (
            <button
              type="button"
              className="page-action-btn dialog-confirm-btn"
              disabled={isBusy || isLoading}
              onClick={() => void openSteamDialog()}
            >
              {isBusy ? "Connecting..." : "Enable"}
            </button>
          )}
        </div>
      </div>

      <div className="integration-card">
        <div className="integration-card-details">
          <div className="integration-card-icon" aria-hidden="true">
            <Spotify size={22} />
          </div>
          <div className="min-w-0">
            <div className="fw-medium text-body">Spotify</div>
            <small className="text-body-secondary">
              {isLoading
                ? "Checking integration status..."
                : spotifyEnabled
                  ? "Spotify credentials configured. Playback control will be available."
                  : "Connect Spotify to control playback from Panel Control."}
            </small>
          </div>
        </div>
        <div className="integration-status-actions">
          {spotifyEnabled && (
            <span className="integration-status integration-status-enabled">
              Enabled
            </span>
          )}
          {spotifyEnabled ? (
            <button
              type="button"
              className="page-action-btn"
              disabled={isBusy || isLoading}
              onClick={() => void disableSpotify()}
            >
              {isBusy ? "Disabling..." : "Disable"}
            </button>
          ) : (
            <button
              type="button"
              className="page-action-btn dialog-confirm-btn"
              disabled={isBusy || isLoading}
              onClick={() => void openSpotifyDialog()}
            >
              {isBusy ? "Connecting..." : "Enable"}
            </button>
          )}
        </div>
      </div>

      <div className="integration-card">
        <div className="integration-card-details">
          <div className="integration-card-icon" aria-hidden="true">
            <span style={{ fontSize: 22 }}>🎮</span>
          </div>
          <div className="min-w-0">
            <div className="fw-medium text-body">RAWG</div>
            <small className="text-body-secondary">
              {isLoading
                ? "Checking integration status..."
                : rawgEnabled
                  ? "RAWG API key configured. Non-Steam game artwork will be fetched."
                  : "Add a RAWG API key to fetch artwork for non-Steam games like Minecraft."}
            </small>
          </div>
        </div>
        <div className="integration-status-actions">
          {rawgEnabled && (
            <span className="integration-status integration-status-enabled">
              Enabled
            </span>
          )}
          {rawgEnabled ? (
            <button
              type="button"
              className="page-action-btn"
              disabled={isBusy || isLoading}
              onClick={() => void disableRawg()}
            >
              {isBusy ? "Disabling..." : "Disable"}
            </button>
          ) : (
            <button
              type="button"
              className="page-action-btn dialog-confirm-btn"
              disabled={isBusy || isLoading}
              onClick={() => void openRawgDialog()}
            >
              {isBusy ? "Connecting..." : "Enable"}
            </button>
          )}
        </div>
      </div>

      {errorMessage && (
        <p className="text-danger small mt-3 mb-0" role="alert">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
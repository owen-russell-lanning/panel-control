import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Discord } from "react-bootstrap-icons";
import { XLg } from "react-bootstrap-icons";

export function IntegrationsSettingsPage(): React.JSX.Element {
  const [discordEnabled, setDiscordEnabled] = useState(false);
  const [steamEnabled, setSteamEnabled] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>();
  const [steamDialogOpen, setSteamDialogOpen] = useState(false);
  const [steamApiKeyInput, setSteamApiKeyInput] = useState("");

  useEffect(() => {
    let active = true;
    void Promise.all([
      window.panel?.discordMic.getStatus(),
      window.panel?.steam.getApiKey(),
    ]).then(
      ([discordStatus, apiKey]) => {
        if (active) {
          setDiscordEnabled(Boolean(discordStatus));
          setSteamEnabled(apiKey !== null && apiKey !== undefined);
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

  const openSteamDialog = () => {
    setSteamApiKeyInput("");
    setSteamDialogOpen(true);
  };

  const closeSteamDialog = () => {
    setSteamDialogOpen(false);
    setSteamApiKeyInput("");
  };

  const saveSteamApiKey = async () => {
    setIsBusy(true);
    setErrorMessage(undefined);
    try {
      const key = steamApiKeyInput.trim() || null;
      const savedKey = await window.panel?.steam.setApiKey(key);
      setSteamEnabled(savedKey !== null && savedKey !== undefined);
      setSteamDialogOpen(false);
      setSteamApiKeyInput("");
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

  const steamDialog = steamDialogOpen ? (
    createPortal(
      <div className="dialog-backdrop" onClick={() => void closeSteamDialog()}>
        <div
          className="dialog-panel p-4"
          role="alertdialog"
          aria-modal="true"
          aria-label="Enable Steam Integration"
          onClick={(event) => event.stopPropagation()}
        >
          <div className="d-flex align-items-center justify-content-between mb-4">
            <h2 className="page-title mb-0">Enable Steam Integration</h2>
            <button
              type="button"
              className="icon-btn"
              aria-label="Close dialog"
              onClick={() => void closeSteamDialog()}
            >
              <XLg size={16} />
            </button>
          </div>
          <p className="text-body-secondary mb-4">
            Get a Steam Web API key at{" "}
            <a
              href="https://steamcommunity.com/dev/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="link-primary"
            >
              steamcommunity.com/dev/apikey
            </a>
            . Once configured, Panel Control will look up Steam user names
            for game profiles instead of showing account IDs.
          </p>
          <div className="mb-3">
            <label className="form-label">Steam Web API key</label>
            <input
              type="password"
              className="form-control"
              value={steamApiKeyInput}
              onChange={(event) => setSteamApiKeyInput(event.target.value)}
              placeholder="Enter your Steam Web API key"
              disabled={isBusy}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  void saveSteamApiKey();
                } else if (event.key === "Escape") {
                  void closeSteamDialog();
                }
              }}
            />
          </div>
          <div className="d-flex justify-content-end gap-2">
            <button
              type="button"
              className="page-action-btn"
              disabled={isBusy}
              onClick={() => void closeSteamDialog()}
            >
              Cancel
            </button>
            <button
              type="button"
              className="page-action-btn dialog-confirm-btn"
              disabled={isBusy || !steamApiKeyInput.trim()}
              onClick={() => void saveSteamApiKey()}
            >
              {isBusy ? "Saving..." : "Enable"}
            </button>
          </div>
        </div>
      </div>,
      document.body
    )
  ) : null;

  return (
    <div className="settings-panel integrations-settings p-3 px-4">
      {steamDialog}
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
            <img src="src/assets/steam.png" alt="" width={22} height={22} />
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

      {errorMessage && (
        <p className="text-danger small mt-3 mb-0" role="alert">
          {errorMessage}
        </p>
      )}
    </div>
  );
}

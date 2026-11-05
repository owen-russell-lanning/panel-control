import React, { useEffect, useState } from "react";
import { Discord } from "react-bootstrap-icons";

export function IntegrationsSettingsPage(): React.JSX.Element {
  const [isEnabled, setIsEnabled] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>();

  useEffect(() => {
    let active = true;
    void window.panel?.discordMic.getStatus().then(
      (enabled) => {
        if (active) {
          setIsEnabled(enabled);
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

  const enableIntegration = async () => {
    setIsBusy(true);
    setErrorMessage(undefined);
    try {
      await window.panel?.discordMic.openAuthorizationDialog();
      setIsEnabled(await window.panel?.discordMic.getStatus() ?? false);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setIsBusy(false);
    }
  };

  const disconnect = async () => {
    setIsBusy(true);
    setErrorMessage(undefined);
    try {
      await window.panel?.discordMic.disconnect();
      setIsEnabled(false);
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
                : isEnabled
                  ? "Enabled on this device. Discord must be running to use its features."
                  : "Connect Discord to use its features in Panel Control."}
            </small>
          </div>
        </div>
        <div className="integration-status-actions">
          {isEnabled && (
            <span className="integration-status integration-status-enabled">
              Enabled
            </span>
          )}
          {isEnabled ? (
            <button
              type="button"
              className="page-action-btn"
              disabled={isBusy || isLoading}
              onClick={() => void disconnect()}
            >
              {isBusy ? "Disconnecting..." : "Disconnect"}
            </button>
          ) : (
            <button
              type="button"
              className="page-action-btn dialog-confirm-btn"
              disabled={isBusy || isLoading}
              onClick={() => void enableIntegration()}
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
      {isEnabled && (
        <p className="text-body-secondary small mt-3 mb-0">
          Disconnecting removes the locally stored authorization. You can
          enable Discord again at any time.
        </p>
      )}
    </div>
  );
}

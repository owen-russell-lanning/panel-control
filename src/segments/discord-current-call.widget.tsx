import React, { useEffect, useRef, useState } from "react";
import { TelephoneFill } from "react-bootstrap-icons";

interface CurrentCall {
  channelName: string;
  participantCount?: number;
}

export function DiscordCurrentCallWidget(): React.JSX.Element {
  const [isConfigured, setIsConfigured] = useState<boolean>();
  const [currentCall, setCurrentCall] = useState<CurrentCall | null>();
  const [errorMessage, setErrorMessage] = useState<string>();
  const [isLoading, setIsLoading] = useState(true);
  const requestInFlight = useRef(false);

  useEffect(() => {
    if (!window.panel) {
      return;
    }
    let active = true;
    const refresh = async () => {
      if (requestInFlight.current) {
        return;
      }
      requestInFlight.current = true;
      try {
        const call = await window.panel?.discordMic.getCurrentCall();
        if (active) {
          setCurrentCall(call ?? null);
          setIsConfigured(call !== undefined);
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
      } finally {
        requestInFlight.current = false;
      }
    };
    void refresh();
    const interval = window.setInterval(() => void refresh(), 3000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  const participantLabel =
    currentCall?.participantCount === undefined
      ? undefined
      : `${currentCall.participantCount} ${
          currentCall.participantCount === 1 ? "person" : "people"
        }`;

  return (
    <div className="discord-current-call" title={errorMessage}>
      <div className="discord-current-call-content">
        <TelephoneFill
          className="discord-current-call-icon"
          aria-hidden="true"
        />
        <div className="discord-current-call-details">
          <span className="discord-current-call-title">
            {currentCall?.channelName ??
              (isConfigured === false
                ? "Connect Discord"
                : isLoading
                  ? "Checking Discord..."
                  : errorMessage
                  ? "Discord unavailable"
                  : "Not in a call")}
          </span>
          {participantLabel && (
            <span className="discord-current-call-participants">
              {participantLabel}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

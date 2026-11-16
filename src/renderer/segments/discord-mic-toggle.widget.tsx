import React, { useEffect, useRef, useState } from "react";
import {
  Discord,
  MicFill,
  MicMuteFill,
  VolumeMuteFill,
  VolumeUpFill,
} from "react-bootstrap-icons";
import { AppPage } from "../../shared/types";
import { setActiveSubPage, setCurrentPage } from "../store";
import { useAppDispatch } from "../store/hooks";

type VoiceState = {
  muted: boolean;
  deafened: boolean;
};

export function DiscordMicToggleWidget(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const [isConfigured, setIsConfigured] = useState<boolean | undefined>();
  const [voiceState, setVoiceState] = useState<VoiceState>();
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>();
  const [touchInputActive, setTouchInputActive] = useState(false);
  const requestInFlight = useRef(false);

  useEffect(() => {
    if (!window.panel) {
      return;
    }
    let active = true;
    void window.panel.discordMic.getStatus().then(
      (configured) => {
        if (active) {
          setIsConfigured(configured);
        }
      },
      (error: unknown) => {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : String(error)
          );
        }
      }
    );
    const refreshState = async () => {
      if (requestInFlight.current) {
        return;
      }
      requestInFlight.current = true;
      try {
        const state = await window.panel?.discordMic.getState();
        if (active) {
          setVoiceState(state);
          if (state === undefined) {
            setIsConfigured(false);
          } else {
            setIsConfigured(true);
            setErrorMessage(undefined);
          }
        }
      } catch (error) {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : String(error)
          );
        }
      } finally {
        requestInFlight.current = false;
      }
    };
    void refreshState();
    const interval = window.setInterval(() => void refreshState(), 3000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  const toggleVoiceSetting = async (setting: "microphone" | "deafen") => {
    if (isConfigured === false) {
      dispatch(setCurrentPage(AppPage.Settings));
      dispatch(setActiveSubPage("integrations"));
      return;
    }
    if (isConfigured === undefined) {
      setErrorMessage("Checking Discord integration status. Try again shortly.");
      return;
    }
    setIsBusy(true);
    requestInFlight.current = true;
    setErrorMessage(undefined);
    try {
      const value =
        setting === "microphone"
          ? await window.panel?.discordMic.toggle()
          : await window.panel?.discordMic.toggleDeafen();
      if (typeof value !== "boolean") {
        throw new Error("Discord did not return the voice state");
      }
      setVoiceState((current) => ({
        muted: setting === "microphone" ? value : current?.muted ?? false,
        deafened: setting === "deafen" ? value : current?.deafened ?? false,
      }));
      setIsConfigured(true);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      requestInFlight.current = false;
      setIsBusy(false);
    }
  };

  const microphoneLabel =
    isConfigured === false
      ? "Connect Discord"
      : voiceState?.muted
        ? "Unmute Discord microphone"
        : "Mute Discord microphone";
  const deafenLabel =
    isConfigured === false
      ? "Connect Discord"
      : voiceState?.deafened
        ? "Undeafen Discord"
        : "Deafen Discord";

  return (
    <div
      className={`discord-voice-controls ${
        touchInputActive ? "discord-voice-controls-touch" : ""
      }`}
      title={errorMessage}
      onPointerDown={(event) =>
        setTouchInputActive(event.pointerType === "touch")
      }
      onPointerMove={(event) => {
        if (event.pointerType === "mouse" && touchInputActive) {
          setTouchInputActive(false);
        }
      }}
    >
      <Discord className="discord-voice-icon" aria-hidden="true" />
      <button
        type="button"
        className={`discord-mic-toggle ${
          voiceState?.muted ? "discord-mic-toggle-muted" : ""
        }`}
        aria-label={microphoneLabel}
        aria-pressed={voiceState?.muted}
        disabled={isBusy}
        onClick={(event) => {
          event.stopPropagation();
          void toggleVoiceSetting("microphone");
        }}
      >
        {isBusy ? (
          <span className="spinner-border spinner-border-sm" aria-hidden="true" />
        ) : voiceState?.muted ? (
          <MicMuteFill size={28} />
        ) : (
          <MicFill size={28} />
        )}
        <span className="discord-mic-toggle-label">
          {isConfigured === false ? "Discord" : voiceState?.muted ? "Muted" : "Mic"}
        </span>
      </button>
      <button
        type="button"
        className={`discord-mic-toggle ${
          voiceState?.deafened ? "discord-mic-toggle-muted" : ""
        }`}
        aria-label={deafenLabel}
        aria-pressed={voiceState?.deafened}
        disabled={isBusy}
        onClick={(event) => {
          event.stopPropagation();
          void toggleVoiceSetting("deafen");
        }}
      >
        {isBusy ? (
          <span className="spinner-border spinner-border-sm" aria-hidden="true" />
        ) : voiceState?.deafened ? (
          <VolumeMuteFill size={28} />
        ) : (
          <VolumeUpFill size={28} />
        )}
        <span className="discord-mic-toggle-label">
          {isConfigured === false
            ? "Discord"
            : voiceState?.deafened
              ? "Deafened"
              : "Deafen"}
        </span>
      </button>
    </div>
  );
}

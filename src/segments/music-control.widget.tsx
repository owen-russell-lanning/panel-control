import React, { useState, useEffect } from "react";
import { PauseFill, PlayFill, SkipEndFill, SkipStartFill } from "react-bootstrap-icons";
import { togglePlaybackStatusOptimistic, setCurrentTrack } from "../store";
import { useAppDispatch, useAppSelector } from "../store/hooks";

export function MusicControlWidget(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const track = useAppSelector((state) => state.music.currentTrack);
  const [touchInputActive, setTouchInputActive] = useState(false);
  useEffect(() => {
    if (!window.panel?.music) {
      return;
    }
    // Immediate fetch to get current track right away
    void window.panel.music.getCurrent().then((currentTrack) => {
      dispatch(setCurrentTrack(currentTrack));
    });

    const unsubscribe = window.panel.music.onCurrent((currentTrack) => {
      dispatch(setCurrentTrack(currentTrack));
    });
    return () => {
      unsubscribe();
    };
  }, [dispatch]);
  const isPlaying = track?.playbackStatus === "Playing";

  const handleCommand = (
    event: React.MouseEvent,
    command: "previous" | "playPause" | "next"
  ) => {
    event.stopPropagation();
    if (command === "playPause") {
      dispatch(togglePlaybackStatusOptimistic());
    }
    void window.panel?.music.sendCommand(command, track?.player);
  };

  return (
    <div
      className={`music-control-widget ${
        touchInputActive ? "music-controls-touch" : ""
      }`}
      onPointerDown={(event) =>
        setTouchInputActive(event.pointerType === "touch")
      }
      onPointerMove={(event) => {
        if (event.pointerType === "mouse" && touchInputActive) {
          setTouchInputActive(false);
        }
      }}
    >
      <button
        type="button"
        className="music-control-button"
        aria-label="Previous Track"
        title="Previous Track"
        onClick={(event) => handleCommand(event, "previous")}
      >
        <SkipStartFill size={36} />
      </button>
      <button
        type="button"
        className="music-control-button music-control-play-pause"
        aria-label={isPlaying ? "Pause" : "Play"}
        title={isPlaying ? "Pause" : "Play"}
        onClick={(event) => handleCommand(event, "playPause")}
      >
        {isPlaying ? <PauseFill size={36} /> : <PlayFill size={36} />}
      </button>
      <button
        type="button"
        className="music-control-button"
        aria-label="Next Track"
        title="Next Track"
        onClick={(event) => handleCommand(event, "next")}
      >
        <SkipEndFill size={36} />
      </button>
    </div>
  );
}

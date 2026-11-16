import { useEffect, useRef, useState } from "react";
import { useLayoutSegmentEditing } from "./layout-segment.context";

export function useMasterVolume(): {
  volume?: number;
  errorMessage?: string;
  isEditing: boolean;
  isAdjusting: React.MutableRefObject<boolean>;
  handleChange: (value: number) => void;
  commitPendingValue: () => void;
} {
  const isEditing = useLayoutSegmentEditing();
  const [volume, setVolume] = useState<number>();
  const [errorMessage, setErrorMessage] = useState<string>();
  const isAdjusting = useRef(false);
  const requestInFlight = useRef(false);
  const activeWrites = useRef(0);
  const writeQueue = useRef(Promise.resolve());
  const pendingValue = useRef<number | undefined>(undefined);
  const debounceTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!window.panel) {
      return;
    }
    let active = true;
    const refresh = async () => {
      if (requestInFlight.current || isAdjusting.current) {
        return;
      }
      requestInFlight.current = true;
      try {
        const currentVolume = await window.panel?.system.getMasterVolume();
        if (active && typeof currentVolume === "number") {
          setVolume(currentVolume);
          setErrorMessage(undefined);
        }
      } catch (error) {
        if (active) {
          setErrorMessage(
            error instanceof Error ? error.message : String(error)
          );
        }
      } finally {
        requestInFlight.current = activeWrites.current > 0;
      }
    };
    void refresh();
    const interval = window.setInterval(() => void refresh(), 2000);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.clearTimeout(debounceTimer.current);
      // StrictMode replays effects; leaving this set would make the replayed
      // effect skip its initial fetch and wait for the 2s interval.
      if (activeWrites.current === 0) {
        requestInFlight.current = false;
      }
    };
  }, []);

  const applyVolume = async (value: number, releaseAdjustment: boolean) => {
    activeWrites.current += 1;
    requestInFlight.current = true;
    const write = writeQueue.current.then(async () => {
      const appliedVolume = await window.panel?.system.setMasterVolume(value);
      if (typeof appliedVolume !== "number") {
        throw new Error("Unable to set system volume");
      }
      setVolume(appliedVolume);
      setErrorMessage(undefined);
    });
    writeQueue.current = write.then(
      () => undefined,
      () => undefined
    );
    try {
      await write;
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      if (releaseAdjustment) {
        isAdjusting.current = false;
      }
      activeWrites.current -= 1;
      requestInFlight.current = activeWrites.current > 0;
    }
  };

  const handleChange = (value: number) => {
    pendingValue.current = value;
    setVolume(value);
    setErrorMessage(undefined);
    window.clearTimeout(debounceTimer.current);
    debounceTimer.current = window.setTimeout(() => {
      if (pendingValue.current !== undefined) {
        void applyVolume(pendingValue.current, false);
        pendingValue.current = undefined;
      }
    }, 140);
  };

  const commitPendingValue = () => {
    if (pendingValue.current === undefined) {
      isAdjusting.current = false;
      return;
    }
    window.clearTimeout(debounceTimer.current);
    const value = pendingValue.current;
    pendingValue.current = undefined;
    void applyVolume(value, true);
  };

  return {
    volume,
    errorMessage,
    isEditing,
    isAdjusting,
    handleChange,
    commitPendingValue,
  };
}

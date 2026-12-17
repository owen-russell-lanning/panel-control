import { useEffect, useRef, useState } from "react";
import { useLayoutSegmentEditing } from "./layout-segment.context";
import { audioService } from "../services/audio.service";

export type UseMasterVolumeReturn = {
  volume?: number;
  errorMessage?: string;
  isEditing: boolean;
  isAdjusting: React.MutableRefObject<boolean>;
  handleChange: (value: number) => void;
  commitPendingValue: () => void;
};

const VOLUME_POLL_INTERVAL_MS = 2_000;
const VOLUME_DEBOUNCE_MS = 300;

export function useMasterVolume({
  isEditing,
}: { isEditing?: boolean } = {}): UseMasterVolumeReturn {
  const segmentEditing = useLayoutSegmentEditing();

  // State
  const [volume, setVolume] = useState<number>();
  const [errorMessage, setErrorMessage] = useState<string>();

  // Refs
  const isAdjusting = useRef(false);
  const requestInFlight = useRef(false);
  const activeWrites = useRef(0);
  const pendingValue = useRef<number | undefined>(undefined);
  const debounceTimer = useRef<number | undefined>(undefined);

  // Effects
  useEffect(() => {
    if (!window.panel) {
      return;
    }
    let active = true;

    const refresh = async (): Promise<void> => {
      if (requestInFlight.current || isAdjusting.current) {
        return;
      }
      requestInFlight.current = true;
      try {
        const currentVolume = await audioService.getMasterVolume();
        if (
          active &&
          typeof currentVolume === "number" &&
          !isAdjusting.current &&
          pendingValue.current === undefined &&
          activeWrites.current === 0
        ) {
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
    const interval = window.setInterval(() => void refresh(), VOLUME_POLL_INTERVAL_MS);
    return () => {
      active = false;
      window.clearInterval(interval);
      if (debounceTimer.current !== undefined) {
        window.clearTimeout(debounceTimer.current);
        debounceTimer.current = undefined;
      }
      if (activeWrites.current === 0) {
        requestInFlight.current = false;
      }
    };
  }, []);

  // Volume application
  const applyVolume = async (value: number): Promise<void> => {
    activeWrites.current += 1;
    requestInFlight.current = true;
    try {
      const appliedVolume = await audioService.setMasterVolume(value);
      if (typeof appliedVolume !== "number") {
        throw new Error("Unable to set system volume");
      }
      setErrorMessage(undefined);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      activeWrites.current -= 1;
      requestInFlight.current = activeWrites.current > 0;
    }
  };

  const applyPendingValue = (): void => {
    const value = pendingValue.current;
    pendingValue.current = undefined;
    if (value !== undefined) {
      void applyVolume(value);
    }
  };

  // User interaction
  const handleChange = (value: number): void => {
    pendingValue.current = value;
    setVolume(value);
    setErrorMessage(undefined);
    if (debounceTimer.current !== undefined) {
      window.clearTimeout(debounceTimer.current);
    }
    debounceTimer.current = window.setTimeout(() => {
      debounceTimer.current = undefined;
      applyPendingValue();
    }, VOLUME_DEBOUNCE_MS);
  };

  const commitPendingValue = (): void => {
    if (debounceTimer.current !== undefined) {
      window.clearTimeout(debounceTimer.current);
      debounceTimer.current = undefined;
    }
    applyPendingValue();
    isAdjusting.current = false;
  };

  return {
    volume,
    errorMessage,
    isEditing: segmentEditing ?? isEditing ?? false,
    isAdjusting,
    handleChange,
    commitPendingValue,
  };
}

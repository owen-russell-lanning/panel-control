import { useEffect, useState } from "react";
import { audioService } from "../services/audio.service";
import { AudioApplication } from "../../shared/types/audio-application";

export type UseAudioApplicationsReturn = {
  isLoading: boolean;
  errorMessage?: string;
};

const APPLICATIONS_POLL_INTERVAL_MS = 2_500;

export function useAudioApplications({
  setApplications,
}: {
  setApplications: React.Dispatch<React.SetStateAction<AudioApplication[]>>;
}): UseAudioApplicationsReturn {
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string>();

  useEffect(() => {
    if (!window.panel) {
      return;
    }
    let active = true;

    const refresh = async (): Promise<void> => {
      try {
        const nextApplications = await audioService.getAudioApplications();
        if (active && nextApplications) {
          setApplications(nextApplications);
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
      }
    };

    void refresh();
    const interval = window.setInterval(
      () => void refresh(),
      APPLICATIONS_POLL_INTERVAL_MS
    );
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [setApplications]);

  return {
    isLoading,
    errorMessage,
  };
}

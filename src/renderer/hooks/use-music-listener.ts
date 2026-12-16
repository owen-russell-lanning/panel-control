import { useEffect } from "react";
import { useAppDispatch } from "../store/hooks";
import { store } from "../store";
import { musicListener } from "../store/music.listener";

export function useMusicListener(): void {
  const dispatch = useAppDispatch();

  useEffect(() => {
    const unsubscribeMusic = musicListener.start(dispatch, store.getState);
    return () => {
      unsubscribeMusic?.();
    };
  }, [dispatch]);
}

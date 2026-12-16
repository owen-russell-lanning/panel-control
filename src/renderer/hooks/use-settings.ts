import { useEffect } from "react";
import { useAppDispatch } from "../store/hooks";
import { loadSettings } from "../store";

export function useLoadSettings(): void {
  const dispatch = useAppDispatch();

  useEffect(() => {
    dispatch(loadSettings());
  }, [dispatch]);
}

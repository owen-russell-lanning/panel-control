import { useEffect, useRef } from "react";
import { useAppDispatch } from "../store/hooks";
import { setSystemMetrics, setAppMetrics } from "../store";
import { SystemMetrics, AppMetrics } from "../../shared/types";

export function useSystemMetrics(): void {
  const dispatch = useAppDispatch();
  const latestMetricsRef = useRef<SystemMetrics | undefined>(undefined);
  const hasReceivedInitialMetricsRef = useRef(false);

  useEffect(() => {
    if (!window.panel) {
      return;
    }
    let active = true;
    const unsubscribe = window.panel.system.onMetrics((metrics) => {
      latestMetricsRef.current = metrics;
      dispatch(setSystemMetrics(metrics));
    });
    void window.panel.system.getMetrics().then((metrics) => {
      if (active && !hasReceivedInitialMetricsRef.current) {
        hasReceivedInitialMetricsRef.current = true;
        latestMetricsRef.current = metrics;
        dispatch(setSystemMetrics(metrics));
      }
    });
    return () => {
      active = false;
      latestMetricsRef.current = undefined;
      hasReceivedInitialMetricsRef.current = false;
      unsubscribe();
    };
  }, [dispatch]);
}

export function useAppMetrics(): void {
  const dispatch = useAppDispatch();
  const latestAppMetricsRef = useRef<AppMetrics | undefined>(undefined);
  const hasReceivedInitialAppMetricsRef = useRef(false);

  useEffect(() => {
    if (!window.panel) {
      return;
    }
    let active = true;
    const unsubscribe = window.panel.app.onMetrics((metrics) => {
      latestAppMetricsRef.current = metrics;
      dispatch(setAppMetrics(metrics));
    });
    void window.panel.app.getMetrics().then((metrics) => {
      if (active && !hasReceivedInitialAppMetricsRef.current) {
        hasReceivedInitialAppMetricsRef.current = true;
        latestAppMetricsRef.current = metrics;
        dispatch(setAppMetrics(metrics));
      }
    });
    return () => {
      active = false;
      latestAppMetricsRef.current = undefined;
      hasReceivedInitialAppMetricsRef.current = false;
      unsubscribe();
    };
  }, [dispatch]);
}

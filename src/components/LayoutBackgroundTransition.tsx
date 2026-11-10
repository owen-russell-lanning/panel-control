import React, { useEffect, useState } from "react";

interface Props {
  style: React.CSSProperties | undefined;
}

interface BackgroundLayers {
  current: React.CSSProperties | undefined;
  previous: React.CSSProperties | undefined;
  hasPrevious: boolean;
  transitionId: number;
  initialized: boolean;
}

const TRANSITION_DURATION_MS = 700;

export function LayoutBackgroundTransition({
  style,
}: Props): React.JSX.Element {
  const [layers, setLayers] = useState<BackgroundLayers>({
    current: style,
    previous: undefined,
    hasPrevious: false,
    transitionId: 0,
    initialized: false,
  });

  useEffect(() => {
    if (!layers.initialized) {
      setLayers((current) => ({
        ...current,
        current: style,
        initialized: true,
      }));
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setLayers((current) => ({
        ...current,
        previous: undefined,
        hasPrevious: false,
      }));
    }, TRANSITION_DURATION_MS);

    setLayers((current) => ({
      current: style,
      previous: current.current,
      hasPrevious: true,
      transitionId: current.transitionId + 1,
      initialized: true,
    }));

    return () => window.clearTimeout(timeoutId);
  }, [style?.backgroundImage, style?.backgroundColor]);

  return (
    <>
      {layers.hasPrevious && (
        <div
          key={`previous-${layers.transitionId}`}
          aria-hidden="true"
          className="layout-background-transition previous"
          style={layers.previous}
        />
      )}
      <div
        key={`current-${layers.transitionId}`}
        aria-hidden="true"
        className={`layout-background-transition current ${
          layers.hasPrevious ? "entering" : ""
        }`}
        style={layers.current}
      />
    </>
  );
}

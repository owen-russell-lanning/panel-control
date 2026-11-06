import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Dash, Fullscreen } from "react-bootstrap-icons";
import { PageHeader } from "../components/PageHeader";
import { LayoutGrid } from "../components/LayoutGrid";
import { LayoutBackgroundTransition } from "../components/LayoutBackgroundTransition";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { goBackLayout, loadLayouts, markStartupFullscreenApplied } from "../store";
import { useActiveSegmentTypes } from "../segments";
import {
  getLayoutBackgroundImage,
  getLayoutBackgroundStyle,
} from "../utils/layout-background.util";
import { getImageHighlightColor, hexToRgbTriplet } from "../utils/color.util";

export function DashboardPage(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const [isDashboardFullscreen, setIsDashboardFullscreen] = useState(false);
  const swipeStartRef = useRef<{
    touchId: number;
    x: number;
    y: number;
  } | null>(null);
  const mainLayoutId = useAppSelector(
    (state) => state.settings.settings.mainLayoutId
  );
  const startFullscreen = useAppSelector(
    (state) => state.settings.settings.startFullscreen
  );
  const settingsLoaded = useAppSelector((state) => state.settings.hasLoaded);
  const startupFullscreenApplied = useAppSelector(
    (state) => state.settings.startupFullscreenApplied
  );
  const dashboardLayoutId = useAppSelector(
    (state) => state.ui.dashboardLayoutId
  );
  const dashboardLayoutTransition = useAppSelector(
    (state) => state.ui.dashboardLayoutTransition
  );
  const mainLayout = useAppSelector((state) =>
    state.layouts.layouts.find(
      (layout) => layout.id === (dashboardLayoutId ?? mainLayoutId)
    )
  );
  const useDesktopBackground = useAppSelector(
    (state) => state.settings.settings.theme?.useDesktopBackground
  );
  const desktopBackground = useAppSelector(
    (state) => state.ui.desktopBackground
  );
  const currentGameArtwork = useAppSelector(
    (state) => state.game.currentGameBackgroundArtwork
  );
  const [backgroundHighlight, setBackgroundHighlight] = useState<{
    image: string;
    color: string;
  }>();
  const previousLayoutRef = useRef(mainLayout);
  const [outgoingLayout, setOutgoingLayout] = useState(mainLayout);

  const backgroundImage = getLayoutBackgroundImage(
    mainLayout?.background,
    useDesktopBackground,
    desktopBackground,
    currentGameArtwork
  );
  const useDynamicHighlightColor =
    mainLayout?.theme?.dynamicHighlightColor === true &&
    mainLayout.background === "current-game" &&
    Boolean(currentGameArtwork);

  const backgroundStyle = getLayoutBackgroundStyle(
    mainLayout?.background,
    useDesktopBackground,
    desktopBackground,
    currentGameArtwork
  );

  useEffect(() => {
    if (!useDynamicHighlightColor || !backgroundImage) {
      setBackgroundHighlight(undefined);
      return;
    }

    let active = true;
    void getImageHighlightColor(backgroundImage).then(
      (color) => {
        if (active) {
          setBackgroundHighlight({ image: backgroundImage, color });
        }
      },
      (error: unknown) => {
        console.error("Failed to get highlight color from layout background:", error);
        if (active) {
          setBackgroundHighlight(undefined);
        }
      }
    );
    return () => {
      active = false;
    };
  }, [backgroundImage, useDynamicHighlightColor]);

  const resolvedHighlightColor =
    backgroundImage === backgroundHighlight?.image
      ? backgroundHighlight?.color
      : undefined;
  const highlightStyle: React.CSSProperties =
    useDynamicHighlightColor && resolvedHighlightColor
      ? ({
          "--bs-primary": resolvedHighlightColor,
          "--bs-primary-rgb": hexToRgbTriplet(resolvedHighlightColor),
          "--theme-highlight-color": resolvedHighlightColor,
        } as React.CSSProperties)
      : {};

  useActiveSegmentTypes(
    mainLayout?.segments,
    mainLayout?.background === "current-game"
  );

  useEffect(() => {
    dispatch(loadLayouts());
  }, [dispatch]);

  useLayoutEffect(() => {
    const previousLayout = previousLayoutRef.current;
    if (previousLayout?.id === mainLayout?.id) {
      previousLayoutRef.current = mainLayout;
      return;
    }

    previousLayoutRef.current = mainLayout;
    setOutgoingLayout(
      dashboardLayoutTransition === "back" ? previousLayout : undefined
    );
  }, [dashboardLayoutTransition, mainLayout]);

  useEffect(() => {
    if (settingsLoaded && !startupFullscreenApplied) {
      dispatch(markStartupFullscreenApplied());
      if (startFullscreen) {
        setIsDashboardFullscreen(true);
      }
    }
  }, [dispatch, settingsLoaded, startFullscreen, startupFullscreenApplied]);

  useEffect(() => {
    if (!isDashboardFullscreen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsDashboardFullscreen(false);
      }
    };
    const handleTouchStart = (event: TouchEvent) => {
      const touch = event.changedTouches[0];
      if (touch && touch.clientY <= 32) {
        swipeStartRef.current = {
          touchId: touch.identifier,
          x: touch.clientX,
          y: touch.clientY,
        };
      }
    };
    const handleTouchMove = (event: TouchEvent) => {
      const start = swipeStartRef.current;
      if (!start) {
        return;
      }
      const touch = Array.from(event.touches).find(
        ({ identifier }) => identifier === start.touchId
      );
      if (!touch) {
        return;
      }
      const deltaY = touch.clientY - start.y;
      const deltaX = Math.abs(touch.clientX - start.x);
      if (deltaY > 8 && deltaX <= 80) {
        event.preventDefault();
      }
      if (deltaY >= 64 && deltaX <= 80) {
        swipeStartRef.current = null;
        setIsDashboardFullscreen(false);
      } else if (deltaY < -12 || deltaX > 60) {
        swipeStartRef.current = null;
      }
    };
    const clearSwipe = (event: TouchEvent) => {
      if (
        Array.from(event.changedTouches).some(
          ({ identifier }) => identifier === swipeStartRef.current?.touchId
        )
      ) {
        swipeStartRef.current = null;
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("touchstart", handleTouchStart, {
      capture: true,
      passive: true,
    });
    window.addEventListener("touchmove", handleTouchMove, {
      capture: true,
      passive: false,
    });
    window.addEventListener("touchend", clearSwipe, true);
    window.addEventListener("touchcancel", clearSwipe, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("touchstart", handleTouchStart, true);
      window.removeEventListener("touchmove", handleTouchMove, true);
      window.removeEventListener("touchend", clearSwipe, true);
      window.removeEventListener("touchcancel", clearSwipe, true);
    };
  }, [isDashboardFullscreen]);

  const canGoBack = dashboardLayoutId !== null;

  useEffect(() => {
    if (!canGoBack) {
      return;
    }
    let touchStartX: number | null = null;
    let touchStartY: number | null = null;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        dispatch(goBackLayout());
      }
    };
    const handleTouchStart = (event: TouchEvent) => {
      const touch = event.changedTouches[0];
      if (touch) {
        touchStartX = touch.clientX;
        touchStartY = touch.clientY;
      }
    };
    const handleTouchEnd = (event: TouchEvent) => {
      if (touchStartX === null || touchStartY === null) {
        return;
      }
      const startX = touchStartX;
      const startY = touchStartY;
      touchStartX = null;
      touchStartY = null;
      const touch = event.changedTouches[0];
      if (!touch) {
        return;
      }
      const deltaX = touch.clientX - startX;
      const deltaY = touch.clientY - startY;
      if (deltaX <= -40 && Math.abs(deltaY) <= Math.abs(deltaX) * 2) {
        dispatch(goBackLayout());
      }
    };
    if (!isDashboardFullscreen) {
      window.addEventListener("keydown", handleKeyDown);
    }
    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchend", handleTouchEnd);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchend", handleTouchEnd);
    };
  }, [canGoBack, isDashboardFullscreen, dispatch]);

  return (
    <div
      className={`container-fluid ${
        isDashboardFullscreen ? "p-0" : "p-4"
      } page-fill`}
      style={highlightStyle}
    >
      <LayoutBackgroundTransition style={backgroundStyle} />
      {!isDashboardFullscreen && (
        <PageHeader
          title="Dashboard"
          actions={
            <>
              <button
                type="button"
                className="icon-btn"
                aria-label="Collapse window"
                title="Collapse window"
                onClick={() => void window.panel?.window.collapse()}
              >
                <Dash size={20} />
              </button>
              <button
                type="button"
                className="icon-btn"
                aria-label="Enter fullscreen"
                title="Enter fullscreen"
                onClick={() => setIsDashboardFullscreen(true)}
              >
                <Fullscreen size={20} />
              </button>
            </>
          }
        />
      )}
      <div
        className="dashboard-layout-stage"
      >
        {dashboardLayoutTransition === "back" && outgoingLayout && (
          <div
            className="dashboard-layout-transition dashboard-layout-transition-exit"
            onAnimationEnd={(event) => {
              if (event.target === event.currentTarget) {
                setOutgoingLayout(undefined);
              }
            }}
          >
            <LayoutGrid segments={outgoingLayout.segments} hideScrollbar />
          </div>
        )}
        <div
          key={mainLayout?.id ?? "no-layout"}
          className={`dashboard-layout-transition ${
            dashboardLayoutTransition === "back"
              ? "dashboard-layout-transition-back"
              : ""
          }`}
        >
          {mainLayout ? (
            <LayoutGrid segments={mainLayout.segments} hideScrollbar />
          ) : (
            <p className="text-body-secondary">No main layout selected.</p>
          )}
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Dash, Fullscreen } from "react-bootstrap-icons";
import { PageHeader } from "../components/PageHeader";
import { LayoutGrid } from "../components/LayoutGrid";
import { LayoutBackgroundTransition } from "../components/LayoutBackgroundTransition";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import {
  clearMusicArtworkTransition,
  goBackLayout,
  goBackLayoutWithMusicArtwork,
  loadLayouts,
  markStartupFullscreenApplied,
  setDashboardFullscreen,
  setCurrentTrack,
} from "../store";
import { useActiveSegmentTypes } from "../segments";
import {
  getLayoutBackgroundImage,
  getLayoutBackgroundStyle,
} from "../../shared/utils/layout-background.util";
import { getImageHighlightColor, hexToRgbTriplet } from "../../shared/utils/color.util";

export function DashboardPage(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const isDashboardFullscreen = useAppSelector(
    (state) => state.ui.isDashboardFullscreen
  );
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
  const suppressDashboardLayoutEnter = useAppSelector(
    (state) => state.ui.suppressDashboardLayoutEnter
  );
  const musicArtworkTransition = useAppSelector(
    (state) => state.ui.musicArtworkTransition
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
  const currentGame = useAppSelector(
    (state) => state.game.currentGame
  );
  const loadingAppModeActive = useAppSelector(
    (state) => state.ui.loadingAppModeActive
  );
  const loadingAppModeFadingOut = useAppSelector(
    (state) => state.ui.loadingAppModeFadingOut
  );
  const loadingAppMode = useAppSelector(
    (state) => state.settings.settings.loadingAppMode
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

  // Override with loading app mode when active
  const finalBackgroundStyle = loadingAppModeActive
    ? { backgroundColor: "#000000" }
    : backgroundStyle;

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
    mainLayout?.background === "current-game" || loadingAppMode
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
      dashboardLayoutTransition === "back" && !suppressDashboardLayoutEnter
        ? previousLayout
        : undefined
    );
  }, [dashboardLayoutTransition, mainLayout, suppressDashboardLayoutEnter]);

  useLayoutEffect(() => {
    if (!musicArtworkTransition) {
      return;
    }

    const matchesArtwork = (image: HTMLImageElement): boolean =>
      image.dataset.musicArtworkTarget === musicArtworkTransition.artworkUrl;
    const target =
      Array.from(
        document.querySelectorAll<HTMLImageElement>(
          ".now-playing-controls-artwork-background [data-music-artwork-target]"
        )
      ).find(matchesArtwork) ??
      Array.from(
        document.querySelectorAll<HTMLImageElement>(
          "[data-music-artwork-target]"
        )
      ).find(matchesArtwork);
    if (!target) {
      dispatch(clearMusicArtworkTransition());
      return;
    }

    const targetRect = target.getBoundingClientRect();
    const artworkWidget = target.closest<HTMLElement>(
      ".now-playing-controls-artwork-background"
    );
    const widget = target.closest<HTMLElement>(".now-playing-controls-widget");
    const artworkForeground = artworkWidget?.querySelector<HTMLElement>(
      ".now-playing-controls-artwork-overlay"
    );
    const content = artworkForeground ?? (artworkWidget ? null : widget);
    const targetOpacity = target.style.opacity;
    const widgetBackground = artworkWidget?.style.background ?? "";
    const contentOpacity = content?.style.opacity ?? "";
    const contentTransform = content?.style.transform ?? "";
    const contentComputedOpacity = content
      ? window.getComputedStyle(content).opacity
      : "1";
    const endBorderRadius = artworkWidget
      ? window.getComputedStyle(artworkWidget).borderRadius
      : window.getComputedStyle(target).borderRadius;
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const flightDuration = prefersReducedMotion ? 1 : 270;
    const revealDuration = prefersReducedMotion ? 1 : 180;

    target.style.opacity = "0";
    if (content) {
      content.style.opacity = "0";
      content.style.transform = "translateY(6px)";
    }
    if (artworkWidget) {
      artworkWidget.style.background = "transparent";
    }

    const overlay = document.createElement("img");
    overlay.src = musicArtworkTransition.artworkUrl;
    overlay.alt = "";
    overlay.setAttribute("aria-hidden", "true");
    Object.assign(overlay.style, {
      position: "fixed",
      zIndex: "2000",
      left: `${musicArtworkTransition.source.left}px`,
      top: `${musicArtworkTransition.source.top}px`,
      width: `${musicArtworkTransition.source.width}px`,
      height: `${musicArtworkTransition.source.height}px`,
      margin: "0",
      objectFit: "cover",
      borderRadius: musicArtworkTransition.source.borderRadius,
      pointerEvents: "none",
      willChange: "left, top, width, height, border-radius",
    });
    document.body.append(overlay);

    let animation: Animation | undefined;
    let revealAnimation: Animation | undefined;
    let overlayFadeAnimation: Animation | undefined;
    let frame = 0;
    let cancelled = false;
    let revealStarted = false;
    let transitionFinished = false;

    const restoreStyles = (): void => {
      target.style.opacity = targetOpacity;
      if (content) {
        content.style.opacity = contentOpacity;
        content.style.transform = contentTransform;
      }
      revealAnimation?.cancel();
      revealAnimation = undefined;
      overlayFadeAnimation?.cancel();
      overlayFadeAnimation = undefined;
      if (artworkWidget) {
        artworkWidget.style.background = widgetBackground;
      }
    };
    const finishTransition = (): void => {
      if (transitionFinished) {
        return;
      }
      transitionFinished = true;
      overlay.remove();
      restoreStyles();
      dispatch(clearMusicArtworkTransition());
    };
    const revealContent = (): void => {
      if (cancelled || revealStarted) {
        return;
      }
      revealStarted = true;
      target.style.opacity = targetOpacity;
      if (artworkWidget) {
        artworkWidget.style.background = widgetBackground;
      }
      overlayFadeAnimation = overlay.animate(
        [{ opacity: 1 }, { opacity: 0 }],
        {
          duration: revealDuration,
          easing: "ease-out",
          fill: "forwards",
        }
      );
      overlayFadeAnimation.onfinish = finishTransition;
      if (content) {
        content.style.opacity = contentOpacity;
        content.style.transform = contentTransform;
        if (!artworkWidget) {
          revealAnimation = content.animate(
            [
              { opacity: 0, transform: "translateY(6px)" },
              {
                opacity: Number(contentComputedOpacity),
                transform: "translateY(0)",
              },
            ],
            {
              duration: revealDuration,
              easing: "cubic-bezier(0.22, 1, 0.36, 1)",
              fill: "forwards",
            }
          );
        }
      }
    };
    const startAnimation = (): void => {
      if (cancelled) {
        return;
      }
      frame = window.requestAnimationFrame(() => {
        animation = overlay.animate(
          [
            {
              left: `${musicArtworkTransition.source.left}px`,
              top: `${musicArtworkTransition.source.top}px`,
              width: `${musicArtworkTransition.source.width}px`,
              height: `${musicArtworkTransition.source.height}px`,
              borderRadius: musicArtworkTransition.source.borderRadius,
            },
            {
              left: `${targetRect.left}px`,
              top: `${targetRect.top}px`,
              width: `${targetRect.width}px`,
              height: `${targetRect.height}px`,
              borderRadius: endBorderRadius,
            },
          ],
          {
            duration: flightDuration,
            easing: "ease-in",
            fill: "forwards",
          }
        );
        animation.onfinish = revealContent;
      });
    };

    void overlay.decode().then(startAnimation, (error: unknown) => {
      if (cancelled) {
        return;
      }
      console.warn("Unable to decode linked music artwork for transition:", error);
      finishTransition();
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      animation?.cancel();
      overlay.remove();
      restoreStyles();
    };
  }, [dashboardLayoutId, dispatch, mainLayout?.id, musicArtworkTransition]);

  useEffect(() => {
    if (settingsLoaded && !startupFullscreenApplied) {
      dispatch(markStartupFullscreenApplied());
      if (startFullscreen) {
        dispatch(setDashboardFullscreen(true));
      }
    }
  }, [dispatch, settingsLoaded, startFullscreen, startupFullscreenApplied]);

  useEffect(() => {
    if (!isDashboardFullscreen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        dispatch(setDashboardFullscreen(false));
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
        dispatch(setDashboardFullscreen(false));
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

  const track = useAppSelector((state) => state.music.currentTrack);
  const trackRef = useRef(track);
  trackRef.current = track;

  useEffect(() => {
    if (!window.panel?.music) {
      return;
    }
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

  const dispatchGoBack = (): void => {
    const currentTrack = trackRef.current;
    if (currentTrack?.artUrl) {
      const sourceImage = document.querySelector<HTMLImageElement>(
        ".now-playing-controls-artwork-background [data-music-artwork-target]"
      );
      const rect = sourceImage?.getBoundingClientRect();
      if (
        sourceImage &&
        rect &&
        rect.width > 0 &&
        rect.height > 0 &&
        sourceImage.dataset.musicArtworkTarget === currentTrack.artUrl
      ) {
        const artworkContainer = sourceImage.closest<HTMLElement>(
          ".now-playing-controls-artwork-background"
        );
        const containerRect = artworkContainer?.getBoundingClientRect();
        dispatch(
          goBackLayoutWithMusicArtwork({
            artworkUrl: currentTrack.artUrl,
            source: {
              left: containerRect?.left ?? rect.left,
              top: containerRect?.top ?? rect.top,
              width: containerRect?.width ?? rect.width,
              height: containerRect?.height ?? rect.height,
              borderRadius: window.getComputedStyle(
                artworkContainer ?? sourceImage
              ).borderRadius,
            },
          })
        );
        return;
      }
    }
    dispatch(goBackLayout());
  };

  useEffect(() => {
    if (!canGoBack) {
      return;
    }
    let touchStartX: number | null = null;
    let touchStartY: number | null = null;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        dispatchGoBack();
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
        dispatchGoBack();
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
      <LayoutBackgroundTransition style={finalBackgroundStyle} />
      {loadingAppModeActive && (
        <div
          className={`loading-app-mode-overlay ${loadingAppModeFadingOut ? "fading-out" : ""}`}
          style={
            currentGame?.steamGame?.iconDataUrl
              ? { "--loading-ring-size": "200px" } as React.CSSProperties
              : currentGameArtwork
              ? { "--loading-ring-size": "300px" } as React.CSSProperties
              : {}
          }
        >
          <div className="loading-app-mode-ring" aria-hidden="true" />
          {currentGame?.steamGame?.iconDataUrl ? (
            <img
              src={currentGameArtwork || currentGame?.steamGame?.iconDataUrl}
              alt={currentGame?.steamGame?.name || currentGame?.app?.processName}
              className="loading-app-mode-artwork-small"
            />
          ) : currentGameArtwork ? (
            <img
              src={currentGameArtwork}
              alt={currentGame?.steamGame?.name || currentGame?.app?.processName}
              className="loading-app-mode-artwork"
            />
          ) : currentGame?.steamGame ? (
            <span className="loading-app-mode-title">
              {currentGame?.steamGame.name}
            </span>
          ) : currentGame?.app?.nickname ?? currentGame?.app?.processName ? (
            <span className="loading-app-mode-title">
              {currentGame?.app?.nickname ?? currentGame?.app?.processName}
            </span>
          ) : (
            <span className="loading-app-mode-title">Game Running</span>
          )}
        </div>
      )}
      {!loadingAppModeActive && !isDashboardFullscreen && (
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
                onClick={() => dispatch(setDashboardFullscreen(true))}
              >
                <Fullscreen size={20} />
              </button>
            </>
          }
        />
      )}
      {!loadingAppModeActive && (
        <div
          className={`dashboard-layout-stage ${
            suppressDashboardLayoutEnter
              ? "dashboard-layout-stage-no-enter"
              : ""
          } ${
            musicArtworkTransition ? "dashboard-layout-stage-music-artwork" : ""
          }`}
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
    )}
    </div>
  );
}

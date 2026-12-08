import { useEffect, useRef } from "react";

const SWIPE_DOWN_DISTANCE = 64;
const SWIPE_DOWN_MAX_HORIZONTAL_DRIFT = 80;
const SWIPE_DOWN_ABORT_UPWARD_DRIFT = -12;
const SWIPE_BACK_DISTANCE = 40;

interface TouchSwipePoint {
  id: number;
  x: number;
  y: number;
}

interface PointerSwipePoint {
  id: number;
  x: number;
  y: number;
}

function isFormControlTarget(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    Boolean(
      target.closest("input, select, textarea, [contenteditable='true']")
    )
  );
}

function hasHorizontalScrollAncestor(target: EventTarget | null): boolean {
  let current = target instanceof Element ? target : null;
  while (current && current !== document.documentElement) {
    const style = window.getComputedStyle(current);
    if (
      (style.overflowX === "auto" || style.overflowX === "scroll") &&
      current.scrollWidth > current.clientWidth
    ) {
      return true;
    }
    current = current.parentElement;
  }
  return false;
}

function suppressNextClick(): void {
  let timerId = 0;
  const handleClick = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    cleanup();
  };
  const cleanup = () => {
    window.clearTimeout(timerId);
    window.removeEventListener("click", handleClick, true);
  };
  window.addEventListener("click", handleClick, true);
  timerId = window.setTimeout(cleanup, 300);
}

interface TopEdgeSwipeDownOptions {
  enabled: boolean;
  topEdgeSwipeStartY: number | undefined;
  onSwipeDown: () => void;
}

export function useTopEdgeSwipeDown({
  enabled,
  topEdgeSwipeStartY,
  onSwipeDown,
}: TopEdgeSwipeDownOptions): void {
  const onSwipeDownRef = useRef(onSwipeDown);
  onSwipeDownRef.current = onSwipeDown;

  useEffect(() => {
    if (!enabled || topEdgeSwipeStartY === undefined) {
      return;
    }

    let touchStart: TouchSwipePoint | null = null;
    let pointerStart: PointerSwipePoint | null = null;

    const completeSwipe = () => {
      touchStart = null;
      pointerStart = null;
      suppressNextClick();
      onSwipeDownRef.current();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onSwipeDownRef.current();
      }
    };

    const handleTouchStart = (event: TouchEvent) => {
      const touch = event.changedTouches[0];
      if (!touch || touch.clientY > topEdgeSwipeStartY) {
        return;
      }
      touchStart = {
        id: touch.identifier,
        x: touch.clientX,
        y: touch.clientY,
      };
      if (event.cancelable) {
        event.preventDefault();
      }
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (!touchStart) {
        return;
      }
      const touch = Array.from(event.touches).find(
        ({ identifier }) => identifier === touchStart?.id
      );
      if (!touch) {
        return;
      }
      const deltaY = touch.clientY - touchStart.y;
      const deltaX = Math.abs(touch.clientX - touchStart.x);
      if (
        deltaY < SWIPE_DOWN_ABORT_UPWARD_DRIFT ||
        deltaX > SWIPE_DOWN_MAX_HORIZONTAL_DRIFT
      ) {
        touchStart = null;
        return;
      }
      if (event.cancelable) {
        event.preventDefault();
      }
      if (deltaY >= SWIPE_DOWN_DISTANCE) {
        completeSwipe();
      }
    };

    const handleTouchEnd = (event: TouchEvent) => {
      if (!touchStart) {
        return;
      }
      const touch = Array.from(event.changedTouches).find(
        ({ identifier }) => identifier === touchStart?.id
      );
      if (!touch) {
        return;
      }
      const deltaY = touch.clientY - touchStart.y;
      const deltaX = Math.abs(touch.clientX - touchStart.x);
      touchStart = null;
      if (
        deltaY >= SWIPE_DOWN_DISTANCE &&
        deltaX <= SWIPE_DOWN_MAX_HORIZONTAL_DRIFT
      ) {
        completeSwipe();
      }
    };

    const handleTouchCancel = (event: TouchEvent) => {
      if (
        touchStart &&
        Array.from(event.changedTouches).some(
          ({ identifier }) => identifier === touchStart?.id
        )
      ) {
        touchStart = null;
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (
        event.pointerType === "mouse" &&
        (event.button !== 0 || isFormControlTarget(event.target))
      ) {
        return;
      }
      if (event.clientY > topEdgeSwipeStartY) {
        return;
      }
      pointerStart = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
      };
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!pointerStart || event.pointerId !== pointerStart.id) {
        return;
      }
      const deltaY = event.clientY - pointerStart.y;
      const deltaX = Math.abs(event.clientX - pointerStart.x);
      if (
        deltaY < SWIPE_DOWN_ABORT_UPWARD_DRIFT ||
        deltaX > SWIPE_DOWN_MAX_HORIZONTAL_DRIFT
      ) {
        pointerStart = null;
        return;
      }
      if (deltaY >= SWIPE_DOWN_DISTANCE) {
        completeSwipe();
      }
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (!pointerStart || event.pointerId !== pointerStart.id) {
        return;
      }
      const deltaY = event.clientY - pointerStart.y;
      const deltaX = Math.abs(event.clientX - pointerStart.x);
      pointerStart = null;
      if (
        deltaY >= SWIPE_DOWN_DISTANCE &&
        deltaX <= SWIPE_DOWN_MAX_HORIZONTAL_DRIFT
      ) {
        completeSwipe();
      }
    };

    const handlePointerCancel = (event: PointerEvent) => {
      if (pointerStart?.id === event.pointerId) {
        pointerStart = null;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("touchstart", handleTouchStart, {
      capture: true,
      passive: false,
    });
    window.addEventListener("touchmove", handleTouchMove, {
      capture: true,
      passive: false,
    });
    window.addEventListener("touchend", handleTouchEnd, true);
    window.addEventListener("touchcancel", handleTouchCancel, true);
    window.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("pointermove", handlePointerMove, true);
    window.addEventListener("pointerup", handlePointerUp, true);
    window.addEventListener("pointercancel", handlePointerCancel, true);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("touchstart", handleTouchStart, true);
      window.removeEventListener("touchmove", handleTouchMove, true);
      window.removeEventListener("touchend", handleTouchEnd, true);
      window.removeEventListener("touchcancel", handleTouchCancel, true);
      window.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("pointermove", handlePointerMove, true);
      window.removeEventListener("pointerup", handlePointerUp, true);
      window.removeEventListener("pointercancel", handlePointerCancel, true);
    };
  }, [enabled, topEdgeSwipeStartY]);
}

interface SwipeBackOptions {
  enabled: boolean;
  enableEscape?: boolean;
  onBack: () => void;
}

export function useSwipeBack({
  enabled,
  enableEscape = true,
  onBack,
}: SwipeBackOptions): void {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let touchStart: TouchSwipePoint | null = null;
    let pointerStart: PointerSwipePoint | null = null;

    const completeSwipeBack = () => {
      touchStart = null;
      pointerStart = null;
      suppressNextClick();
      onBackRef.current();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onBackRef.current();
      }
    };

    const shouldIgnoreTarget = (target: EventTarget | null): boolean =>
      isFormControlTarget(target) || hasHorizontalScrollAncestor(target);

    const handleTouchStart = (event: TouchEvent) => {
      const touch = event.changedTouches[0];
      if (!touch || shouldIgnoreTarget(event.target)) {
        return;
      }
      touchStart = {
        id: touch.identifier,
        x: touch.clientX,
        y: touch.clientY,
      };
    };

    const handleTouchEnd = (event: TouchEvent) => {
      if (!touchStart) {
        return;
      }
      const touch = Array.from(event.changedTouches).find(
        ({ identifier }) => identifier === touchStart?.id
      );
      if (!touch) {
        return;
      }
      const deltaX = touch.clientX - touchStart.x;
      const deltaY = touch.clientY - touchStart.y;
      touchStart = null;
      if (
        deltaX <= -SWIPE_BACK_DISTANCE &&
        Math.abs(deltaY) <= Math.abs(deltaX) * 2
      ) {
        completeSwipeBack();
      }
    };

    const handleTouchCancel = (event: TouchEvent) => {
      if (
        touchStart &&
        Array.from(event.changedTouches).some(
          ({ identifier }) => identifier === touchStart?.id
        )
      ) {
        touchStart = null;
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse" && event.button !== 0) {
        return;
      }
      if (shouldIgnoreTarget(event.target)) {
        return;
      }
      pointerStart = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
      };
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (!pointerStart || event.pointerId !== pointerStart.id) {
        return;
      }
      const deltaX = event.clientX - pointerStart.x;
      const deltaY = event.clientY - pointerStart.y;
      pointerStart = null;
      if (
        deltaX <= -SWIPE_BACK_DISTANCE &&
        Math.abs(deltaY) <= Math.abs(deltaX) * 2
      ) {
        completeSwipeBack();
      }
    };

    const handlePointerCancel = (event: PointerEvent) => {
      if (pointerStart?.id === event.pointerId) {
        pointerStart = null;
      }
    };

    if (enableEscape) {
      window.addEventListener("keydown", handleKeyDown);
    }
    window.addEventListener("touchstart", handleTouchStart, {
      capture: true,
      passive: true,
    });
    window.addEventListener("touchend", handleTouchEnd, true);
    window.addEventListener("touchcancel", handleTouchCancel, true);
    window.addEventListener("pointerdown", handlePointerDown, true);
    window.addEventListener("pointerup", handlePointerUp, true);
    window.addEventListener("pointercancel", handlePointerCancel, true);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("touchstart", handleTouchStart, true);
      window.removeEventListener("touchend", handleTouchEnd, true);
      window.removeEventListener("touchcancel", handleTouchCancel, true);
      window.removeEventListener("pointerdown", handlePointerDown, true);
      window.removeEventListener("pointerup", handlePointerUp, true);
      window.removeEventListener("pointercancel", handlePointerCancel, true);
    };
  }, [enabled, enableEscape]);
}

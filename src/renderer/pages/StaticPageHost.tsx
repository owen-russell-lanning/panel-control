import React, { useEffect } from "react";
import { PageHeader } from "../components/PageHeader";
import { closeStaticPage } from "../store";
import { useAppDispatch } from "../store/hooks";
import { StaticPageId } from "../../shared/types";
import { VolumeMixerPage } from "./VolumeMixerPage";

const STATIC_PAGES: Record<
  StaticPageId,
  { title: string; subtitle: string; component: React.ComponentType }
> = {
  [StaticPageId.VolumeMixer]: {
    title: "Volume mixer",
    subtitle: "Master output and applications with active audio streams.",
    component: VolumeMixerPage,
  },
};

interface Props {
  pageId: StaticPageId;
}

export function StaticPageHost({ pageId }: Props): React.JSX.Element {
  const dispatch = useAppDispatch();
  const page = STATIC_PAGES[pageId];
  const Page = page.component;

  useEffect(() => {
    let touchStartX: number | null = null;
    let touchStartY: number | null = null;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        dispatch(closeStaticPage());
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
        dispatch(closeStaticPage());
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchend", handleTouchEnd);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchend", handleTouchEnd);
    };
  }, [dispatch]);

  return (
    <div className="container-fluid p-4 static-page-container">
      <PageHeader
        title={page.title}
        subtitle={page.subtitle}
        showMenu={false}
      />
      <Page />
    </div>
  );
}

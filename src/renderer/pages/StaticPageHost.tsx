import React from "react";
import { PageHeader } from "../components/PageHeader";
import { useSwipeBack } from "../hooks/use-swipe-gestures";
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

  useSwipeBack({
    enabled: true,
    onBack: () => dispatch(closeStaticPage()),
  });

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

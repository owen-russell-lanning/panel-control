import React, { useEffect } from "react";
import { ChevronRight, Controller } from "react-bootstrap-icons";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { loadDisplays, setActiveSubPage } from "../store";
import { PageHeader } from "../components/PageHeader";
import {
  AdvancedSettingsPage,
  DisplaysSettingsPage,
  GameSettingsPage,
  GeneralSettingsPage,
  IntegrationsSettingsPage,
  SettingsHomeView,
  ThemeSettingsPage,
} from "../components/settings";

export function SettingsPage(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const activeSubPageId = useAppSelector((state) => state.settings.activeSubPageId);

  useEffect(() => {
    dispatch(loadDisplays());
  }, [dispatch]);

  const isGameSettingsOpen = activeSubPageId === "games";
  const isIntegrationsSettingsOpen = activeSubPageId === "integrations";
  const isSubPageOpen = Boolean(activeSubPageId) || isGameSettingsOpen;

  return (
    <>
      <div className="container-fluid p-4">
        <div className="page-container">
          <PageHeader
            title={
              isGameSettingsOpen
                ? "Game Monitoring"
                : isIntegrationsSettingsOpen
                  ? "Integrations"
                  : "Settings"
            }
            subtitle={
              isGameSettingsOpen
                ? "Configure per-game monitoring"
                : isIntegrationsSettingsOpen
                  ? "Manage connected services"
                : activeSubPageId
                  ? `${activeSubPageId.charAt(0).toUpperCase() + activeSubPageId.slice(1)} Settings`
                  : undefined
            }
            onBack={isSubPageOpen ? () => dispatch(setActiveSubPage(null)) : undefined}
          />
          {isGameSettingsOpen ? (
            <GameSettingsPage />
          ) : isIntegrationsSettingsOpen ? (
            <IntegrationsSettingsPage />
          ) : activeSubPageId === "general" ? (
            <GeneralSettingsPage />
          ) : activeSubPageId === "theme" ? (
            <ThemeSettingsPage />
          ) : activeSubPageId === "displays" ? (
            <DisplaysSettingsPage />
          ) : activeSubPageId === "advanced" ? (
            <AdvancedSettingsPage />
          ) : (
            <SettingsHomeView />
          )}
        </div>
      </div>
    </>
  );
}

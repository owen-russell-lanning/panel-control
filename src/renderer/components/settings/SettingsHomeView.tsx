import React from "react";
import {
  ChevronRight,
  Controller,
  Display,
  Gear,
  Link45deg,
  Palette,
  Sliders,
} from "react-bootstrap-icons";
import { useAppDispatch } from "../../store/hooks";
import { setActiveSubPage } from "../../store";

interface SettingsCardProps {
  id: string;
  title: string;
  description: string;
  icon: React.ReactElement;
  onClick: () => void;
}

function SettingsCard({ id, title, description, icon, onClick }: SettingsCardProps) {
  return (
    <button
      key={id}
      type="button"
      className="settings-card-btn d-flex align-items-center justify-content-between p-3 px-4 rounded-3 text-body text-start"
      onClick={onClick}
    >
      <div className="d-flex align-items-center gap-3">
        <div className="text-body-secondary">{icon}</div>
        <div>
          <div className="fw-medium text-body">{title}</div>
          {description && (
            <small className="text-body-secondary d-block mt-1">
              {description}
            </small>
          )}
        </div>
      </div>
      <ChevronRight size={15} className="text-body-secondary" />
    </button>
  );
}

export function SettingsHomeView(): React.JSX.Element {
  const dispatch = useAppDispatch();

  const cards = [
    {
      id: "general",
      title: "General",
      description: "Startup and application behavior",
      icon: <Gear size={18} />,
      onClick: () => dispatch(setActiveSubPage("general")),
    },
    {
      id: "theme",
      title: "Theme",
      description: "Colors and appearance of the application",
      icon: <Palette size={18} />,
      onClick: () => dispatch(setActiveSubPage("theme")),
    },
    {
      id: "displays",
      title: "Displays",
      description: "Choose which monitor the application is shown on",
      icon: <Display size={18} />,
      onClick: () => dispatch(setActiveSubPage("displays")),
    },
    {
      id: "integrations",
      title: "Integrations",
      description: "Connect external services and devices",
      icon: <Link45deg size={18} />,
      onClick: () => dispatch(setActiveSubPage("integrations")),
    },
    {
      id: "advanced",
      title: "Advanced",
      description: "Developer flags and experimental configurations",
      icon: <Sliders size={18} />,
      onClick: () => dispatch(setActiveSubPage("advanced")),
    },
  ];

  return (
    <div className="d-flex flex-column gap-2">
      {cards.map((card) => (
        <SettingsCard key={card.id} {...card} />
      ))}
      <button
        type="button"
        className="settings-card-btn d-flex align-items-center justify-content-between p-3 px-4 rounded-3 text-body text-start"
        onClick={() => dispatch(setActiveSubPage("games"))}
      >
        <div className="d-flex align-items-center gap-3">
          <div className="text-body-secondary">
            <Controller size={18} />
          </div>
          <div>
            <div className="fw-medium text-body">Game Monitoring</div>
            <small className="text-body-secondary d-block mt-1">
              Manage per-game monitoring
            </small>
          </div>
        </div>
        <ChevronRight size={15} className="text-body-secondary" />
      </button>
    </div>
  );
}

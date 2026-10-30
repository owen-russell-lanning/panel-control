import React from "react";
import { Icon } from "react-bootstrap-icons";

interface Props {
  label: string;
  icon?: Icon;
  disabled?: boolean;
  onClick: () => void;
}

export function ActionButton({
  label,
  icon: IconComponent,
  disabled,
  onClick,
}: Props): React.JSX.Element {
  return (
    <button
      type="button"
      className="action-button"
      disabled={disabled}
      onClick={onClick}
    >
      <span className="action-button-label">{label}</span>
      {IconComponent && (
        <IconComponent className="action-button-icon" aria-hidden="true" />
      )}
    </button>
  );
}

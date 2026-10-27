import React from "react";
import { ArrowLeft, List } from "react-bootstrap-icons";
import { useAppDispatch } from "../store/hooks";
import { openMenu } from "../store";

interface Props {
  title: string;
  subtitle?: string;
  onBack?: () => void;
}

export function PageHeader({ title, subtitle, onBack }: Props): React.JSX.Element {
  const dispatch = useAppDispatch();

  return (
    <div className="page-header">
      <div className="d-flex align-items-center gap-2">
        {onBack ? (
          <button
            type="button"
            className="icon-btn"
            aria-label="Back to settings"
            onClick={onBack}
          >
            <ArrowLeft size={22} />
          </button>
        ) : (
          <button
            type="button"
            className="icon-btn"
            aria-label="Open menu"
            onClick={() => dispatch(openMenu())}
          >
            <List size={26} />
          </button>
        )}
        <h1 className="page-title mb-0">{title}</h1>
      </div>
      {subtitle && <div className="page-subtitle text-body-secondary">{subtitle}</div>}
    </div>
  );
}

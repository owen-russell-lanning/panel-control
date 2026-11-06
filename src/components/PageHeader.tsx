import React from "react";
import { ArrowLeft, List } from "react-bootstrap-icons";
import { useAppDispatch } from "../store/hooks";
import { openMenu } from "../store";

interface Props {
  title: React.ReactNode;
  subtitle?: string;
  onBack?: () => void;
  actions?: React.ReactNode;
  showMenu?: boolean;
}

export function PageHeader({
  title,
  subtitle,
  onBack,
  actions,
  showMenu = true,
}: Props): React.JSX.Element {
  const dispatch = useAppDispatch();

  return (
    <div className="page-header">
      <div className="d-flex align-items-center justify-content-between gap-2">
        <div className="d-flex align-items-center gap-2 flex-grow-1">
          {onBack ? (
            <button
              type="button"
              className="icon-btn"
              aria-label="Go back"
              onClick={onBack}
            >
              <ArrowLeft size={22} />
            </button>
          ) : showMenu ? (
            <button
              type="button"
              className="icon-btn"
              aria-label="Open menu"
              onClick={() => dispatch(openMenu())}
            >
              <List size={26} />
            </button>
          ) : null}
          <h1 className="page-title mb-0 flex-grow-1">{title}</h1>
        </div>
        {actions && <div className="d-flex align-items-center gap-2">{actions}</div>}
      </div>
      {subtitle && <div className="page-subtitle text-body-secondary">{subtitle}</div>}
    </div>
  );
}

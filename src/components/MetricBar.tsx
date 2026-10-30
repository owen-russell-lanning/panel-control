import React from "react";

const toFill = (value: number | null | undefined): number =>
  value === null || value === undefined
    ? 0
    : Math.max(0, Math.min(100, value));

interface MetricBarProps {
  ariaLabel: string;
  unavailableText: string;
  trackClassName: string;
  fillClassName: string;
  value: number | null | undefined;
  unit?: string;
}

export function MetricBar({
  ariaLabel,
  unavailableText,
  trackClassName,
  fillClassName,
  value,
  unit = "%",
}: MetricBarProps): React.JSX.Element {
  const unavailable = value === null || value === undefined;
  const fill = toFill(value);

  return (
    <div
      className={trackClassName}
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={unavailable ? undefined : fill}
      aria-valuetext={unavailable ? unavailableText : `${fill}${unit}`}
    >
      <div className={fillClassName} style={{ width: `${fill}%` }} />
    </div>
  );
}

interface MetricFullBarProps {
  className: string;
  ariaLabel: string;
  unavailableText: string;
  label: React.ReactNode;
  valueContent: React.ReactNode;
  value: number | null | undefined;
  unit?: string;
  icon?: React.ReactNode;
  labelTitle?: string;
  valueClassName?: string;
}

export function MetricFullBar({
  className,
  ariaLabel,
  unavailableText,
  label,
  valueContent,
  value,
  unit = "%",
  icon,
  labelTitle,
  valueClassName,
}: MetricFullBarProps): React.JSX.Element {
  const unavailable = value === null || value === undefined;
  const fill = toFill(value);

  return (
    <div
      className={className}
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={unavailable ? undefined : fill}
      aria-valuetext={unavailable ? unavailableText : `${fill}${unit}`}
    >
      <div className={`${className}-fill`} style={{ width: `${fill}%` }} />
      <div className={`${className}-content`}>
        <div className={`${className}-name-group`}>
          {icon}
          <span className={`${className}-name`} title={labelTitle}>
            {label}
          </span>
        </div>
        <span className={valueClassName ?? `${className}-value tabular-nums`}>
          {valueContent}
        </span>
      </div>
    </div>
  );
}

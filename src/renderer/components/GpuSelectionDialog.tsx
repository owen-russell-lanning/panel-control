import React, { useEffect, useState } from "react";
import { XLg } from "react-bootstrap-icons";
import { formatGpuLabel } from "../../shared/utils";
import { GpuInfo } from "../../shared/types";

interface Props {
  onSelect: (gpu: GpuInfo) => void;
  onClose: () => void;
}

export function GpuSelectionDialog({
  onSelect,
  onClose,
}: Props): React.JSX.Element {
  const [gpus, setGpus] = useState<GpuInfo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let active = true;
    window.panel?.system
      .getGpus()
      .then((availableGpus) => {
        if (active) {
          setGpus(availableGpus);
        }
      })
      .catch(() => {
        if (active) {
          setHasError(true);
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div
        className="dialog-panel wide p-5"
        role="dialog"
        aria-modal="true"
        aria-label="Select GPU"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="d-flex align-items-center justify-content-between mb-3">
          <h2 className="page-title mb-0">Select GPU</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <XLg size={16} />
          </button>
        </div>
        {isLoading ? (
          <small className="text-body-secondary">Loading GPUs...</small>
        ) : hasError ? (
          <small className="text-danger">Unable to load GPUs.</small>
        ) : gpus.length === 0 ? (
          <small className="text-body-secondary">No GPUs found.</small>
        ) : (
          <div className="d-flex flex-column gap-1">
            {gpus.map((gpu) => (
              <button
                key={gpu.id}
                type="button"
                className="setting-row-btn"
                onClick={() => onSelect(gpu)}
              >
                <span className="fw-medium text-body text-truncate">
                  {formatGpuLabel(gpu.label)}
                </span>
                <span className="small text-body-secondary tabular-nums">
                  {gpu.usage === null ? "Usage unavailable" : `${gpu.usage}%`}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

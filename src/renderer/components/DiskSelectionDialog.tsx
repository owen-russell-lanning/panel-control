import React, { useEffect, useState } from "react";
import { XLg } from "react-bootstrap-icons";
import { DiskInfo } from "../../shared/types";

interface Props {
  onSelect: (disk: DiskInfo) => void;
  onClose: () => void;
}

export function DiskSelectionDialog({
  onSelect,
  onClose,
}: Props): React.JSX.Element {
  const [disks, setDisks] = useState<DiskInfo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let active = true;
    window.panel?.system
      .getDisks()
      .then((availableDisks) => {
        if (active) {
          setDisks(availableDisks);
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
        aria-label="Select disk"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="d-flex align-items-center justify-content-between mb-3">
          <h2 className="page-title mb-0">Select disk</h2>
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
          <small className="text-body-secondary">Loading disks...</small>
        ) : hasError ? (
          <small className="text-danger">Unable to load disks.</small>
        ) : disks.length === 0 ? (
          <small className="text-body-secondary">No disks found.</small>
        ) : (
          <div className="d-flex flex-column gap-1">
            {disks.map((disk) => (
              <button
                key={disk.id}
                type="button"
                className="setting-row-btn"
                onClick={() => onSelect(disk)}
              >
                <span className="fw-medium text-body text-truncate">
                  {disk.label}
                </span>
                <span className="small text-body-secondary tabular-nums">
                  {disk.usedBytes === null
                    ? `Usage unavailable / ${(disk.totalBytes / 1e9).toFixed(1)} GB`
                    : `${(disk.usedBytes / 1e9).toFixed(1)} / ${(disk.totalBytes / 1e9).toFixed(1)} GB`}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
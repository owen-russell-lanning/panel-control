import React, { useEffect, useRef } from "react";
import { Check2, Plus } from "react-bootstrap-icons";
import { PageHeader } from "../components/PageHeader";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import {
  createLayout,
  editLayout,
  loadLayouts,
  openLayoutEditor,
} from "../store";

export function LayoutsPage(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const layouts = useAppSelector((state) => state.layouts.layouts);
  const selectedLayoutId = useAppSelector(
    (state) => state.layouts.selectedLayoutId
  );
  const isCreating = useRef(false);

  useEffect(() => {
    dispatch(loadLayouts());
  }, [dispatch]);

  const handleCreateLayout = async () => {
    if (isCreating.current) {
      return;
    }
    isCreating.current = true;
    await dispatch(createLayout("New layout"));
    dispatch(openLayoutEditor());
  };

  return (
    <div className="container-fluid p-4">
      <PageHeader
        title="Layouts"
        actions={
          <button
            type="button"
            className="page-action-btn"
            onClick={handleCreateLayout}
          >
            <Plus size={16} />
            Create layout
          </button>
        }
      />
      {layouts.length === 0 ? (
        <p className="text-body-secondary">No layouts yet.</p>
      ) : (
        <div className="d-flex flex-column gap-2">
          {layouts.map((layout) => (
            <button
              key={layout.id}
              type="button"
              className={`setting-row-btn ${
                selectedLayoutId === layout.id ? "selected" : ""
              }`}
              aria-pressed={selectedLayoutId === layout.id}
              onClick={() => dispatch(editLayout(layout.id))}
            >
              <span className="fw-medium text-body">{layout.name}</span>
              {selectedLayoutId === layout.id && (
                <Check2 size={16} className="text-body" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

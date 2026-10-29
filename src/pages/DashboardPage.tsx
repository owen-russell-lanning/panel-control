import React, { useEffect } from "react";
import { PageHeader } from "../components/PageHeader";
import { LayoutGrid } from "../components/LayoutGrid";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { loadLayouts } from "../store";

export function DashboardPage(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const mainLayoutId = useAppSelector(
    (state) => state.settings.settings.mainLayoutId
  );
  const mainLayout = useAppSelector((state) =>
    state.layouts.layouts.find((layout) => layout.id === mainLayoutId)
  );

  useEffect(() => {
    dispatch(loadLayouts());
  }, [dispatch]);

  return (
    <div className="container-fluid p-4 page-fill">
      <PageHeader title="Dashboard" />
      {mainLayout ? (
        <LayoutGrid segments={mainLayout.segments} hideScrollbar />
      ) : (
        <p className="text-body-secondary">No main layout selected.</p>
      )}
    </div>
  );
}

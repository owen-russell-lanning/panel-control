import React from "react";
import { PageHeader } from "../components/PageHeader";

export function LayoutsPage(): React.JSX.Element {
  return (
    <div className="container-fluid p-4">
      <div className="page-container">
        <PageHeader title="Layouts" />
        <p className="text-body-secondary">Configure panel layouts.</p>
      </div>
    </div>
  );
}

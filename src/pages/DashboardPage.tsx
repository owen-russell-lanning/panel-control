import React from "react";
import { PageHeader } from "../components/PageHeader";

export function DashboardPage(): React.JSX.Element {
  return (
    <div className="container-fluid p-4">
      <div className="page-container">
        <PageHeader title="Dashboard" />
      </div>
    </div>
  );
}

import React from "react";
import { Columns, Gear, House, X, ChevronRight } from "react-bootstrap-icons";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { closeMenu, setCurrentPage } from "../store";
import { AppPage } from "../../shared/types";

interface MenuItem {
  id: AppPage;
  label: string;
  icon: React.ReactNode;
}

const MENU_ITEMS: MenuItem[] = [
  {
    id: AppPage.Dashboard,
    label: "Dashboard",
    icon: <House size={18} />,
  },
  {
    id: AppPage.Layouts,
    label: "Layouts",
    icon: <Columns size={18} />,
  },
  {
    id: AppPage.Settings,
    label: "Settings",
    icon: <Gear size={18} />,
  },
];

export function SideMenu(): React.JSX.Element {
  const dispatch = useAppDispatch();
  const isMenuOpen = useAppSelector((state) => state.ui.isMenuOpen);
  const currentPage = useAppSelector((state) => state.ui.currentPage);

  return (
    <>
      <div
        className={`side-menu-backdrop${isMenuOpen ? " open" : ""}`}
        onClick={() => dispatch(closeMenu())}
      />
      <aside className={`side-menu${isMenuOpen ? " open" : ""}`}>
        <button
          type="button"
          className="icon-btn"
          aria-label="Close menu"
          onClick={() => dispatch(closeMenu())}
        >
          <X size={22} />
        </button>
        <nav className="d-flex flex-column gap-1 p-3">
          {MENU_ITEMS.map((item) => {
            const isActive = currentPage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={`settings-card-btn d-flex align-items-center justify-content-between p-3 px-4 rounded-3 text-body text-start ${isActive ? "fw-bold" : ""}`}
                onClick={() => {
                  dispatch(setCurrentPage(item.id));
                  dispatch(closeMenu());
                }}
              >
                <div className="d-flex align-items-center gap-3 w-100">
                  <div className="text-body-secondary">{item.icon}</div>
                  <div className="fw-medium text-body">{item.label}</div>
                </div>
                <ChevronRight size={15} className="text-body-secondary" />
              </button>
            );
          })}
        </nav>
      </aside>
    </>
  );
}

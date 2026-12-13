import { Suspense, useState } from "react";
import { Outlet } from "react-router-dom";
import Sidebar, { BottomNav } from "../components/layout/Sidebar.jsx";
import Navbar from "../components/layout/Navbar.jsx";
import ChatWidget from "../components/chat/ChatWidget.jsx";
import EmergencyFab from "../components/layout/EmergencyFab.jsx";
import AppLoading from "./AppLoading.jsx";

export default function AppShell() {
  const [collapsed, setCollapsed] = useState(
    () => window.innerWidth > 1280 ? false : window.innerWidth > 1024
  );
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((c) => !c)}
        mobileOpen={mobileOpen}
        onMobileClose={() => setMobileOpen(false)}
      />
      <div className="app-main">
        <Navbar onMenuClick={() => setMobileOpen(true)} />
        <main id="main-content" tabIndex={-1} className="app-content"><Suspense fallback={<AppLoading />}><Outlet /></Suspense></main>
      </div>
      <BottomNav />
      <ChatWidget />
      <EmergencyFab />
    </div>
  );
}


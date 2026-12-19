import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import AppShell from "./AppShell.jsx";
import AppLoading from "./AppLoading.jsx";

const Landing = lazy(() => import("../pages/Landing.jsx"));
const Dashboard = lazy(() => import("../pages/Dashboard.jsx"));
const CampusMapPage = lazy(() => import("../pages/CampusMap.jsx"));
const Buildings = lazy(() => import("../pages/Buildings.jsx"));
const Faculty = lazy(() => import("../pages/Faculty.jsx"));
const Departments = lazy(() => import("../pages/Departments.jsx"));
const Projects = lazy(() => import("../pages/Projects.jsx"));
const AttendancePermission = lazy(() => import("../pages/AttendancePermission.jsx"));
const Canteen = lazy(() => import("../pages/Canteen.jsx"));
const Hostels = lazy(() => import("../pages/Hostels.jsx"));
const Buses = lazy(() => import("../pages/Buses.jsx"));
const DriverTracking = lazy(() => import("../pages/DriverTracking.jsx"));
const Events = lazy(() => import("../pages/Events.jsx"));
const NotificationCenter = lazy(() => import("../components/notifications/NotificationCenter.jsx"));
const Admin = lazy(() => import("../pages/Admin.jsx"));

export default function App() {
  return (
    <Suspense fallback={<AppLoading />}>
      <Routes>
        <Route path="/home" element={<Landing />} />
        <Route element={<AppShell />}>
          <Route index element={<Dashboard />} />
          <Route path="map" element={<CampusMapPage />} />
          <Route path="map/indoor/:buildingId" element={<Buildings />} />
          <Route path="buildings" element={<Navigate to="/map" replace />} />
          <Route path="faculty" element={<Faculty />} />
          <Route path="departments" element={<Departments />} />
          <Route path="projects" element={<Projects />} />
          <Route path="attendance-permission" element={<AttendancePermission />} />
          <Route path="canteen" element={<Canteen />} />
          <Route path="hostels" element={<Hostels />} />
          <Route path="buses" element={<Buses />} />
          <Route path="driver" element={<DriverTracking />} />
          <Route path="events" element={<Events />} />
          <Route path="notifications" element={<NotificationCenter />} />
          <Route path="admin" element={<Admin />} />
        </Route>
      </Routes>
    </Suspense>
  );
}

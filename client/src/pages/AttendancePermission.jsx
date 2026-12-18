import { LogOut } from "lucide-react";
import { useAuth } from "../app/providers/AuthContext.jsx";
import { PageHeader, SkeletonGrid } from "../components/common/ui.jsx";
import AttendanceAuthCard from "../components/attendance/AttendanceAuthCard.jsx";
import StudentPermissionDashboard from "../components/attendance/StudentPermissionDashboard.jsx";
import HodApprovalDashboard from "../components/attendance/HodApprovalDashboard.jsx";
import FacultyAttendanceDashboard from "../components/attendance/FacultyAttendanceDashboard.jsx";
import AdminPermissionDashboard from "../components/attendance/AdminPermissionDashboard.jsx";

function roleHeading(role) {
  if (role === "student") return "Student Permission";
  if (role === "hod") return "HOD Approvals";
  if (role === "faculty") return "Attendance Permission";
  if (role === "admin") return "Permission Management";
  return "Smart Attendance Permission";
}

export default function AttendancePermission() {
  const { user, loading, logout } = useAuth();

  if (loading) {
    return (
      <div>
        <PageHeader kicker="Academics" title="Smart Attendance Permission" sub="Automated HOD approval, timetable matching, and attendance marking." />
        <SkeletonGrid count={4} height={130} />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        kicker="Academics · Automated Attendance"
        title={roleHeading(user?.role)}
        sub="Roll-number department routing, HOD digital approval, automatic timetable overlap detection, and automated faculty attendance marking."
        actions={user ? (
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="pill pill-info">{user.name || user.username} ({user.role})</span>
            <button type="button" className="btn btn-soft" onClick={logout}>
              <LogOut size={14} /> Sign Out
            </button>
          </div>
        ) : null}
      />

      {!user && <AttendanceAuthCard />}
      {user?.role === "student" && <StudentPermissionDashboard />}
      {user?.role === "hod" && <HodApprovalDashboard />}
      {user?.role === "faculty" && <FacultyAttendanceDashboard />}
      {user?.role === "admin" && <AdminPermissionDashboard />}
      {user && !["student", "hod", "faculty", "admin"].includes(user.role) && (
        <div className="prj-card">
          <p>Your current role (<strong>{user.role}</strong>) does not have an Attendance Permission workspace. Sign out and sign in as a Student, HOD, Faculty, or Admin.</p>
        </div>
      )}
    </div>
  );
}

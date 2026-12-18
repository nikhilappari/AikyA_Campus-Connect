import { useCallback, useEffect, useState } from "react";
import { Download, Plus, ShieldCheck } from "lucide-react";
import { api } from "../../api/client.js";
import { useToast } from "../../app/providers/ToastContext.jsx";
import { Chip, EmptyState, SkeletonGrid } from "../common/ui.jsx";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function exportCsv(filename, rows) {
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AdminPermissionDashboard() {
  const { toast } = useToast();
  const [tab, setTab] = useState("analytics");
  const [loading, setLoading] = useState(true);
  const [analytics, setAnalytics] = useState(null);
  const [allPerms, setAllPerms] = useState([]);
  const [deptFilter, setDeptFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [config, setConfig] = useState({ departments: [], rollConfigs: [], hods: [], timetableSlots: [], faculty: [] });

  const [rollForm, setRollForm] = useState({ rollCode: "", departmentId: "", departmentCode: "", displayName: "", countApprovedPermissionAsPresent: true });
  const [hodForm, setHodForm] = useState({ hodCode: "", name: "", email: "", departmentId: "", designation: "", password: "" });
  const [slotForm, setSlotForm] = useState({
    departmentId: "", academicYear: 3, section: "A", dayOfWeek: "Monday",
    startTime: "10:00", endTime: "11:00", subjectCode: "", subjectName: "", facultyId: "", room: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [an, all, cfg] = await Promise.all([
        api.getAdminPermissionAnalytics(),
        api.getAdminAllPermissions({ departmentId: deptFilter, status: statusFilter }),
        api.getAdminAttendanceConfig(),
      ]);
      setAnalytics(an);
      setAllPerms(all.items || []);
      setConfig(cfg);
      if (cfg.departments?.length > 0) {
        setRollForm((p) => (p.departmentId ? p : { ...p, departmentId: cfg.departments[0]._id }));
        setHodForm((p) => (p.departmentId ? p : { ...p, departmentId: cfg.departments[0]._id }));
        setSlotForm((p) => (p.departmentId ? p : { ...p, departmentId: cfg.departments[0]._id }));
      }
      if (cfg.faculty?.length > 0) {
        setSlotForm((p) => (p.facultyId ? p : { ...p, facultyId: cfg.faculty[0]._id }));
      }
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setLoading(false);
    }
  }, [deptFilter, statusFilter, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleSaveRollConfig(e) {
    e.preventDefault();
    try {
      await api.saveDepartmentRollConfig(rollForm);
      toast(`Saved roll code mapping ${rollForm.rollCode}`, "success");
      setRollForm((p) => ({ ...p, rollCode: "", departmentCode: "", displayName: "" }));
      await loadData();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function handleSaveHod(e) {
    e.preventDefault();
    try {
      await api.saveDepartmentHod({
        ...hodForm,
        password: hodForm.password || undefined,
      });
      toast(`Saved HOD ${hodForm.hodCode}`, "success");
      setHodForm((p) => ({ ...p, hodCode: "", name: "", email: "", designation: "", password: "" }));
      await loadData();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function handleSaveSlot(e) {
    e.preventDefault();
    try {
      await api.saveTimetableSlot({
        ...slotForm,
        academicYear: Number(slotForm.academicYear),
      });
      toast("Timetable slot saved", "success");
      setSlotForm((p) => ({ ...p, subjectCode: "", subjectName: "", room: "" }));
      await loadData();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  if (loading && !analytics) return <SkeletonGrid count={4} height={120} />;

  const s = analytics?.summary || {};
  const auto = analytics?.automation || {};

  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div className="prj-grid-4">
        <div className="prj-stat">
          <div className="prj-stat-label">Total Permission Requests</div>
          <div className="prj-stat-val">{s.total || 0}</div>
        </div>
        <div className="prj-stat">
          <div className="prj-stat-label">Approved</div>
          <div className="prj-stat-val" style={{ color: "var(--green)" }}>{s.approved || 0}</div>
        </div>
        <div className="prj-stat">
          <div className="prj-stat-label">Pending Review</div>
          <div className="prj-stat-val" style={{ color: "var(--amber)" }}>{(s.pending || 0) + (s.clarificationRequired || 0)}</div>
        </div>
        <div className="prj-stat">
          <div className="prj-stat-label">Auto-Marked Attendance</div>
          <div className="prj-stat-val" style={{ color: "var(--cyan)" }}>{auto.autoMarkedPermissionRecords || 0}</div>
        </div>
      </div>

      <div className="chips">
        <Chip active={tab === "analytics"} onClick={() => setTab("analytics")}>Department Analytics</Chip>
        <Chip active={tab === "requests"} onClick={() => setTab("requests")}>All Requests ({allPerms.length})</Chip>
        <Chip active={tab === "hods"} onClick={() => setTab("hods")}>HOD Configuration ({config.hods?.length || 0})</Chip>
        <Chip active={tab === "codes"} onClick={() => setTab("codes")}>Roll Codes & Policy ({config.rollConfigs?.length || 0})</Chip>
        <Chip active={tab === "timetable"} onClick={() => setTab("timetable")}>Timetable Slots ({config.timetableSlots?.length || 0})</Chip>
      </div>

      {/* Department Analytics */}
      {tab === "analytics" && (
        <div className="prj-card" style={{ overflowX: "auto" }}>
          <h3 style={{ marginTop: 0 }}>Department-Wise Permission Statistics</h3>
          <table className="prj-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Department</th>
                <th>Total</th>
                <th>Approved</th>
                <th>Pending</th>
                <th>Rejected</th>
              </tr>
            </thead>
            <tbody>
              {(analytics?.byDepartment || []).map((d) => (
                <tr key={d.departmentId}>
                  <td><strong>{d.code}</strong></td>
                  <td>{d.name}</td>
                  <td>{d.total}</td>
                  <td style={{ color: "var(--green)" }}>{d.approved}</td>
                  <td style={{ color: "var(--amber)" }}>{d.pending}</td>
                  <td style={{ color: "var(--coral)" }}>{d.rejected}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* All Requests */}
      {tab === "requests" && (
        <div className="prj-card" style={{ display: "grid", gap: 12 }}>
          <div className="toolbar-row" style={{ flexWrap: "wrap" }}>
            <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} aria-label="Filter by department">
              <option value="all">All Departments</option>
              {(config.departments || []).map((d) => <option key={d._id} value={d._id}>{d.code} — {d.name}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
              <option value="all">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
              <option value="Clarification Required">Clarification Required</option>
            </select>
            <button
              type="button"
              className="btn btn-soft"
              onClick={() => exportCsv("AIKYA_Attendance_Permissions.csv", [
                ["Request Code", "Roll No", "Student Name", "Dept", "Date", "Time", "Category", "Status", "HOD"],
                ...allPerms.map((p) => [p.requestCode, p.rollNumber, p.studentName, p.departmentCode, p.permissionDate, `${p.startTime}-${p.endTime}`, p.category, p.status, p.hodName || ""]),
              ])}
            >
              <Download size={14} /> Export CSV
            </button>
          </div>

          {allPerms.length === 0 ? (
            <EmptyState icon="📊" title="No permission records found" subtitle="Adjust filters to view records." />
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table className="prj-table">
                <thead>
                  <tr>
                    <th>Ref</th>
                    <th>Roll No</th>
                    <th>Student</th>
                    <th>Dept</th>
                    <th>Date & Time</th>
                    <th>Category</th>
                    <th>Status</th>
                    <th>HOD</th>
                  </tr>
                </thead>
                <tbody>
                  {allPerms.map((p) => (
                    <tr key={p._id}>
                      <td>{p.requestCode}</td>
                      <td><strong>{p.rollNumber}</strong></td>
                      <td>{p.studentName}</td>
                      <td>{p.departmentCode}</td>
                      <td>{p.permissionDate} ({p.startTime}–{p.endTime})</td>
                      <td>{p.category}</td>
                      <td>{p.status}</td>
                      <td>{p.hodName || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* HOD Configuration */}
      {tab === "hods" && (
        <div className="prj-grid-2">
          <form className="prj-card" onSubmit={handleSaveHod} style={{ display: "grid", gap: 10 }}>
            <h3 style={{ margin: 0 }}>Assign / Update Department HOD</h3>
            <label className="admin-field">
              <span>HOD Code (e.g. HOD-AI) *</span>
              <input value={hodForm.hodCode} onChange={(e) => setHodForm({ ...hodForm, hodCode: e.target.value })} required />
            </label>
            <label className="admin-field">
              <span>HOD Full Name *</span>
              <input value={hodForm.name} onChange={(e) => setHodForm({ ...hodForm, name: e.target.value })} required />
            </label>
            <label className="admin-field">
              <span>HOD Email *</span>
              <input type="email" value={hodForm.email} onChange={(e) => setHodForm({ ...hodForm, email: e.target.value })} required />
            </label>
            <label className="admin-field">
              <span>Department *</span>
              <select value={hodForm.departmentId} onChange={(e) => setHodForm({ ...hodForm, departmentId: e.target.value })}>
                {(config.departments || []).map((d) => <option key={d._id} value={d._id}>{d.code} — {d.name}</option>)}
              </select>
            </label>
            <label className="admin-field">
              <span>Password (required for new HOD, optional on update)</span>
              <input type="password" value={hodForm.password} onChange={(e) => setHodForm({ ...hodForm, password: e.target.value })} />
            </label>
            <button type="submit" className="btn btn-primary"><ShieldCheck size={14} /> Save HOD</button>
          </form>

          <div className="prj-card" style={{ overflowX: "auto" }}>
            <h3 style={{ marginTop: 0 }}>Configured HOD Accounts</h3>
            <table className="prj-table">
              <thead>
                <tr><th>HOD Code</th><th>Name</th><th>Email</th><th>Status</th></tr>
              </thead>
              <tbody>
                {(config.hods || []).map((h) => (
                  <tr key={h._id}>
                    <td><strong>{h.hodCode}</strong></td>
                    <td>{h.name}</td>
                    <td>{h.email}</td>
                    <td><span className="pill pill-success">{h.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Roll Codes & Attendance Policy */}
      {tab === "codes" && (
        <div className="prj-grid-2">
          <form className="prj-card" onSubmit={handleSaveRollConfig} style={{ display: "grid", gap: 10 }}>
            <h3 style={{ margin: 0 }}>Configure Roll-Number Department Code</h3>
            <label className="admin-field">
              <span>Roll Code (2 letters, e.g. AI, CS, DS) *</span>
              <input value={rollForm.rollCode} onChange={(e) => setRollForm({ ...rollForm, rollCode: e.target.value })} required />
            </label>
            <label className="admin-field">
              <span>Department *</span>
              <select value={rollForm.departmentId} onChange={(e) => setRollForm({ ...rollForm, departmentId: e.target.value })}>
                {(config.departments || []).map((d) => <option key={d._id} value={d._id}>{d.code} — {d.name}</option>)}
              </select>
            </label>
            <label className="admin-field">
              <span>Department Short Code (e.g. AIML, CSE) *</span>
              <input value={rollForm.departmentCode} onChange={(e) => setRollForm({ ...rollForm, departmentCode: e.target.value })} required />
            </label>
            <label className="admin-field">
              <span>Display Name *</span>
              <input value={rollForm.displayName} onChange={(e) => setRollForm({ ...rollForm, displayName: e.target.value })} required />
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={rollForm.countApprovedPermissionAsPresent}
                onChange={(e) => setRollForm({ ...rollForm, countApprovedPermissionAsPresent: e.target.checked })}
              />
              Count HOD-approved permission toward attendance percentage
            </label>
            <button type="submit" className="btn btn-primary"><Plus size={14} /> Save Roll Code Mapping</button>
          </form>

          <div className="prj-card" style={{ overflowX: "auto" }}>
            <h3 style={{ marginTop: 0 }}>Active Roll-Number Department Codes</h3>
            <table className="prj-table">
              <thead>
                <tr><th>Roll Code</th><th>Dept Code</th><th>Display Name</th><th>Counts as Present</th></tr>
              </thead>
              <tbody>
                {(config.rollConfigs || []).map((c) => (
                  <tr key={c._id}>
                    <td><strong>{c.rollCode}</strong></td>
                    <td>{c.departmentCode}</td>
                    <td>{c.displayName}</td>
                    <td>{c.countApprovedPermissionAsPresent ? "Yes" : "No"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Timetable Slots */}
      {tab === "timetable" && (
        <div className="prj-grid-2">
          <form className="prj-card" onSubmit={handleSaveSlot} style={{ display: "grid", gap: 10 }}>
            <h3 style={{ margin: 0 }}>Add / Update Class Timetable Slot</h3>
            <div className="prj-grid-2">
              <label className="admin-field">
                <span>Department *</span>
                <select value={slotForm.departmentId} onChange={(e) => setSlotForm({ ...slotForm, departmentId: e.target.value })}>
                  {(config.departments || []).map((d) => <option key={d._id} value={d._id}>{d.code}</option>)}
                </select>
              </label>
              <label className="admin-field">
                <span>Year & Section *</span>
                <div style={{ display: "flex", gap: 6 }}>
                  <input type="number" min={1} max={4} value={slotForm.academicYear} onChange={(e) => setSlotForm({ ...slotForm, academicYear: e.target.value })} style={{ width: 64 }} />
                  <input value={slotForm.section} onChange={(e) => setSlotForm({ ...slotForm, section: e.target.value })} placeholder="A" />
                </div>
              </label>
            </div>
            <div className="prj-grid-3">
              <label className="admin-field">
                <span>Day *</span>
                <select value={slotForm.dayOfWeek} onChange={(e) => setSlotForm({ ...slotForm, dayOfWeek: e.target.value })}>
                  {WEEKDAYS.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </label>
              <label className="admin-field">
                <span>Start *</span>
                <input type="time" value={slotForm.startTime} onChange={(e) => setSlotForm({ ...slotForm, startTime: e.target.value })} required />
              </label>
              <label className="admin-field">
                <span>End *</span>
                <input type="time" value={slotForm.endTime} onChange={(e) => setSlotForm({ ...slotForm, endTime: e.target.value })} required />
              </label>
            </div>
            <div className="prj-grid-2">
              <label className="admin-field">
                <span>Subject Code *</span>
                <input value={slotForm.subjectCode} onChange={(e) => setSlotForm({ ...slotForm, subjectCode: e.target.value })} required />
              </label>
              <label className="admin-field">
                <span>Subject Name *</span>
                <input value={slotForm.subjectName} onChange={(e) => setSlotForm({ ...slotForm, subjectName: e.target.value })} required />
              </label>
            </div>
            <label className="admin-field">
              <span>Assigned Faculty *</span>
              <select value={slotForm.facultyId} onChange={(e) => setSlotForm({ ...slotForm, facultyId: e.target.value })}>
                {(config.faculty || []).map((f) => <option key={f._id} value={f._id}>{f.name} ({f.departmentName || "Faculty"})</option>)}
              </select>
            </label>
            <button type="submit" className="btn btn-primary"><Plus size={14} /> Save Timetable Slot</button>
          </form>

          <div className="prj-card" style={{ overflowX: "auto", maxHeight: 460 }}>
            <h3 style={{ marginTop: 0 }}>Configured Timetable Slots ({config.timetableSlots?.length || 0})</h3>
            <table className="prj-table">
              <thead>
                <tr><th>Year/Sec</th><th>Day & Time</th><th>Subject</th><th>Faculty</th></tr>
              </thead>
              <tbody>
                {(config.timetableSlots || []).slice(0, 40).map((s) => (
                  <tr key={s._id}>
                    <td>Y{s.academicYear}-{s.section}</td>
                    <td>{s.dayOfWeek} {s.startTime}–{s.endTime}</td>
                    <td>{s.subjectCode} · {s.subjectName}</td>
                    <td>{s.facultyName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

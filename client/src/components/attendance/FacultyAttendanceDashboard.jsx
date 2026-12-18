import { useCallback, useEffect, useMemo, useState } from "react";
import { Calendar, CheckCircle2, Download, Lock, ShieldCheck, Users } from "lucide-react";
import { api } from "../../api/client.js";
import { useToast } from "../../app/providers/ToastContext.jsx";
import { Chip, EmptyState, SkeletonGrid } from "../common/ui.jsx";

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function weekdayForDate(dateStr) {
  const [y, m, d] = String(dateStr).split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return Number.isFinite(dt.getTime()) ? WEEKDAY_NAMES[dt.getUTCDay()] : "";
}

function downloadCsv(filename, rows) {
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function FacultyAttendanceDashboard() {
  const { toast } = useToast();
  const [tab, setTab] = useState("attendance");
  const [loading, setLoading] = useState(true);
  const [timetable, setTimetable] = useState([]);
  const [todayPerms, setTodayPerms] = useState([]);
  const [upcomingPerms, setUpcomingPerms] = useState([]);
  const [historyPerms, setHistoryPerms] = useState([]);

  const [sessionDate, setSessionDate] = useState(todayIso());
  const [selectedSlotId, setSelectedSlotId] = useState("");
  const [sessionData, setSessionData] = useState(null);
  const [draftStatuses, setDraftStatuses] = useState({});
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [tt, td, up, hist] = await Promise.all([
        api.getFacultyAttendanceTimetable(),
        api.getFacultyTodayPermissions(),
        api.getFacultyUpcomingPermissions(),
        api.getFacultyHistoryPermissions(),
      ]);
      setTimetable(tt.items || []);
      setTodayPerms(td.items || []);
      setUpcomingPerms(up.items || []);
      setHistoryPerms(hist.items || []);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const matchingSlots = useMemo(() => {
    const day = weekdayForDate(sessionDate);
    return timetable.filter((s) => s.dayOfWeek === day);
  }, [timetable, sessionDate]);

  useEffect(() => {
    if (matchingSlots.length > 0 && !matchingSlots.some((s) => s._id === selectedSlotId)) {
      setSelectedSlotId(matchingSlots[0]._id);
    } else if (matchingSlots.length === 0) {
      setSelectedSlotId("");
    }
  }, [matchingSlots, selectedSlotId]);

  async function handleOpenSession() {
    if (!selectedSlotId) return toast("Select a class timetable slot for this weekday", "error");
    setSaving(true);
    try {
      const details = await api.openAttendanceSession(selectedSlotId, sessionDate);
      setSessionData(details);
      setDraftStatuses({});
      toast("Attendance session loaded with HOD-approved permissions synced", "success");
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveMarks() {
    if (!sessionData?.session?._id) return;
    const records = (sessionData.roster || [])
      .filter((r) => !r.lockedByPermission)
      .map((r) => ({
        studentId: r.studentId,
        status: draftStatuses[r.studentId] || (r.status === "Absent" ? "Absent" : "Present"),
      }));
    if (records.length === 0) return toast("No editable student records in this session", "info");
    setSaving(true);
    try {
      const updated = await api.saveAttendanceRecords(sessionData.session._id, records);
      setSessionData(updated);
      setDraftStatuses({});
      toast("Class attendance saved", "success");
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleFinalize() {
    if (!sessionData?.session?._id) return;
    setSaving(true);
    try {
      const updated = await api.finalizeAttendanceSession(sessionData.session._id);
      setSessionData(updated);
      toast("Session finalized and locked", "success");
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleRetroVerify(studentId, approve) {
    if (!sessionData?.session?._id) return;
    setSaving(true);
    try {
      const updated = await api.verifyRetrospectiveAttendance(sessionData.session._id, {
        studentId,
        approve,
        note: approve ? "Verified by faculty" : "Declined by faculty",
      });
      setSessionData(updated);
      toast(approve ? "Retrospective permission applied" : "Retrospective permission declined", "success");
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSaving(false);
    }
  }

  function exportSessionCsv() {
    if (!sessionData) return;
    const rows = [
      ["Roll Number", "Student Name", "Status", "Auto-Marked", "HOD Approval Ref", "Approved By"],
      ...(sessionData.roster || []).map((r) => [
        r.rollNumber,
        r.studentName,
        r.status,
        r.markedAutomatically ? "Yes" : "No",
        r.approvalReference || "",
        r.hodApprovedBy || "",
      ]),
    ];
    downloadCsv(`${sessionData.session.subjectCode}_${sessionData.session.sessionDate}.csv`, rows);
  }

  if (loading && timetable.length === 0) return <SkeletonGrid count={4} height={110} />;

  const activePermList = tab === "today" ? todayPerms : tab === "upcoming" ? upcomingPerms : historyPerms;

  return (
    <div style={{ display: "grid", gap: 18 }}>
      {/* Overview cards */}
      <div className="prj-grid-4">
        <div className="prj-stat">
          <div className="prj-stat-label">Assigned Timetable Slots</div>
          <div className="prj-stat-val">{timetable.length}</div>
        </div>
        <div className="prj-stat">
          <div className="prj-stat-label">Today&apos;s Approved Permissions</div>
          <div className="prj-stat-val" style={{ color: "var(--cyan)" }}>{todayPerms.length}</div>
        </div>
        <div className="prj-stat">
          <div className="prj-stat-label">Upcoming Permissions</div>
          <div className="prj-stat-val" style={{ color: "var(--green)" }}>{upcomingPerms.length}</div>
        </div>
        <div className="prj-stat">
          <div className="prj-stat-label">Total Permission History</div>
          <div className="prj-stat-val">{historyPerms.length}</div>
        </div>
      </div>

      <div className="chips">
        <Chip active={tab === "attendance"} onClick={() => setTab("attendance")}>Automated Class Attendance</Chip>
        <Chip active={tab === "today"} onClick={() => setTab("today")}>Today&apos;s Permission Records ({todayPerms.length})</Chip>
        <Chip active={tab === "upcoming"} onClick={() => setTab("upcoming")}>Upcoming ({upcomingPerms.length})</Chip>
        <Chip active={tab === "history"} onClick={() => setTab("history")}>Permission History ({historyPerms.length})</Chip>
      </div>

      {/* Automated Class Attendance */}
      {tab === "attendance" && (
        <div className="prj-card" style={{ display: "grid", gap: 14 }}>
          <div>
            <h3 style={{ margin: 0 }}>Open Class Attendance Session</h3>
            <p className="muted" style={{ margin: "2px 0 0", fontSize: 13 }}>
              Students with HOD-approved permissions overlapping your class are automatically marked as <strong>PRESENT - APPROVED PERMISSION</strong>.
            </p>
          </div>

          <div className="prj-grid-3" style={{ alignItems: "end" }}>
            <label className="admin-field">
              <span>Class Date</span>
              <input type="date" value={sessionDate} onChange={(e) => setSessionDate(e.target.value)} />
            </label>

            <label className="admin-field">
              <span>Your Timetable Slot ({weekdayForDate(sessionDate) || "—"})</span>
              <select value={selectedSlotId} onChange={(e) => setSelectedSlotId(e.target.value)}>
                {matchingSlots.length === 0 ? (
                  <option value="">No assigned slots on {weekdayForDate(sessionDate)}</option>
                ) : (
                  matchingSlots.map((slot) => (
                    <option key={slot._id} value={slot._id}>
                      {slot.startTime}–{slot.endTime} · {slot.subjectCode} {slot.subjectName} (Y{slot.academicYear} Sec {slot.section})
                    </option>
                  ))
                )}
              </select>
            </label>

            <button type="button" className="btn btn-primary" disabled={saving || !selectedSlotId} onClick={handleOpenSession}>
              <Users size={15} /> {saving ? "Loading..." : "Load Class Attendance"}
            </button>
          </div>

          {sessionData && (
            <div style={{ display: "grid", gap: 12, marginTop: 6 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
                <div>
                  <strong>{sessionData.session.subjectCode} — {sessionData.session.subjectName}</strong>
                  <div className="muted" style={{ fontSize: 13 }}>
                    {sessionData.session.sessionDate} · {sessionData.session.startTime}–{sessionData.session.endTime} · Year {sessionData.session.academicYear} Section {sessionData.session.section}
                    {sessionData.session.finalized && <span className="pill pill-success" style={{ marginLeft: 8 }}><Lock size={11} /> Finalized</span>}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <span className="pill pill-info">Auto Permission: {sessionData.summary.approvedPermission}</span>
                  <span className="pill pill-success">Present: {sessionData.summary.present}</span>
                  <span className="pill pill-danger">Absent: {sessionData.summary.absent}</span>
                  <button type="button" className="btn btn-soft" onClick={exportSessionCsv}>
                    <Download size={14} /> Export CSV
                  </button>
                </div>
              </div>

              <div style={{ overflowX: "auto" }}>
                <table className="prj-table">
                  <thead>
                    <tr>
                      <th>Roll Number</th>
                      <th>Student Name</th>
                      <th>Attendance Status</th>
                      <th>HOD Approval Reference</th>
                      <th>Mark Regular Students</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(sessionData.roster || []).map((row) => {
                      const currentDraft = draftStatuses[row.studentId] || (row.status === "Absent" ? "Absent" : "Present");
                      return (
                        <tr
                          key={row.studentId}
                          style={row.lockedByPermission ? { background: "rgba(34, 211, 238, 0.08)" } : undefined}
                        >
                          <td><strong>{row.rollNumber}</strong></td>
                          <td>{row.studentName}</td>
                          <td>
                            {row.lockedByPermission ? (
                              <span className="pill pill-success" style={{ fontWeight: 700 }}>
                                <ShieldCheck size={13} /> PRESENT - APPROVED PERMISSION
                              </span>
                            ) : row.status === "Absent" ? (
                              <span className="pill pill-danger">Absent</span>
                            ) : row.status === "Present" ? (
                              <span className="pill pill-info">Present</span>
                            ) : (
                              <span className="pill pill-warning">Unmarked</span>
                            )}
                          </td>
                          <td style={{ fontSize: 12 }}>
                            {row.approvalReference ? (
                              <span>
                                <strong>{row.approvalReference}</strong> ({row.hodApprovedBy})
                                {row.retrospectivePendingVerification && (
                                  <span className="pill pill-warning" style={{ marginLeft: 6 }}>Retrospective Verification Needed</span>
                                )}
                              </span>
                            ) : (
                              <span className="muted">—</span>
                            )}
                          </td>
                          <td>
                            {row.lockedByPermission ? (
                              <span className="muted" style={{ fontSize: 12 }}>
                                <Lock size={12} style={{ verticalAlign: "middle" }} /> Auto-locked by HOD approval
                              </span>
                            ) : row.retrospectivePendingVerification ? (
                              <div style={{ display: "flex", gap: 6 }}>
                                <button type="button" className="btn btn-primary" onClick={() => handleRetroVerify(row.studentId, true)}>
                                  Verify Permission
                                </button>
                                <button type="button" className="btn btn-soft" onClick={() => handleRetroVerify(row.studentId, false)}>
                                  Decline
                                </button>
                              </div>
                            ) : sessionData.session.finalized ? (
                              <span className="muted" style={{ fontSize: 12 }}>Session finalized</span>
                            ) : (
                              <select
                                aria-label={`Status for ${row.rollNumber}`}
                                value={currentDraft}
                                onChange={(e) => setDraftStatuses({ ...draftStatuses, [row.studentId]: e.target.value })}
                              >
                                <option value="Present">Present</option>
                                <option value="Absent">Absent</option>
                              </select>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {!sessionData.session.finalized && (
                <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap" }}>
                  <button type="button" className="btn btn-soft" disabled={saving} onClick={handleSaveMarks}>
                    <CheckCircle2 size={14} /> Save Regular Attendance
                  </button>
                  <button type="button" className="btn btn-primary" disabled={saving} onClick={handleFinalize}>
                    <Lock size={14} /> Finalize Session
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Today / Upcoming / History Permission Lists */}
      {tab !== "attendance" && (
        <div className="prj-card" style={{ overflowX: "auto" }}>
          <h3 style={{ marginTop: 0 }}>
            {tab === "today" ? "Today's Approved Permission Students" : tab === "upcoming" ? "Upcoming Approved Permissions" : "Permission History"}
          </h3>
          {activePermList.length === 0 ? (
            <EmptyState icon="📅" title="No approved permission records" subtitle="HOD-approved permissions affecting your classes appear here automatically." />
          ) : (
            <table className="prj-table">
              <thead>
                <tr>
                  <th>Roll Number</th>
                  <th>Student Name</th>
                  <th>Department</th>
                  <th>Subject(s)</th>
                  <th>Date & Time</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {activePermList.map((item) => (
                  <tr key={item._id}>
                    <td><strong>{item.rollNumber}</strong></td>
                    <td>{item.studentName}</td>
                    <td>{item.departmentCode} · Y{item.academicYear}-{item.section}</td>
                    <td>
                      {(item.affectedSessions || []).map((s, i) => (
                        <div key={i} style={{ fontSize: 12 }}>
                          {s.subjectName} ({s.startTime}–{s.endTime})
                        </div>
                      ))}
                    </td>
                    <td style={{ fontSize: 13 }}>
                      <Calendar size={12} style={{ verticalAlign: "middle" }} /> {item.permissionDate} ({item.startTime}–{item.endTime})
                    </td>
                    <td><span className="pill pill-success">{item.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}

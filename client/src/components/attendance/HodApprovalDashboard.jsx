import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, Download, Eye, MessageSquare, Search, XCircle } from "lucide-react";
import { api } from "../../api/client.js";
import { useToast } from "../../app/providers/ToastContext.jsx";
import { Chip, EmptyState, SkeletonGrid } from "../common/ui.jsx";

function statusTone(status) {
  if (status === "Approved") return "success";
  if (status === "Rejected" || status === "Cancelled") return "danger";
  if (status === "Clarification Required") return "warning";
  return "info";
}

export default function HodApprovalDashboard() {
  const { toast } = useToast();
  const [view, setView] = useState("pending");
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [data, setData] = useState({ hod: null, department: null, items: [], summary: {} });
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [actionMode, setActionMode] = useState(null); // "reject" | "clarify" | null
  const [noteInput, setNoteInput] = useState("");
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = view === "pending"
        ? await api.getHodPendingPermissions()
        : await api.getHodAllPermissions({ status: statusFilter });
      setData(res);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setLoading(false);
    }
  }, [view, statusFilter, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data.items || [];
    return (data.items || []).filter(
      (r) =>
        r.rollNumber?.toLowerCase().includes(q) ||
        r.studentName?.toLowerCase().includes(q) ||
        r.category?.toLowerCase().includes(q) ||
        r.requestCode?.toLowerCase().includes(q)
    );
  }, [data.items, search]);

  async function handleApprove(item) {
    setBusyId(item._id);
    try {
      const updated = await api.approveAttendancePermission(item._id);
      const count = updated.affectedSessions?.length || 0;
      toast(
        updated.timetableWarning
          ? `Approved ${updated.requestCode}. ${updated.timetableWarning}`
          : `Approved ${updated.requestCode}. Auto-marked ${count} overlapping class session(s) and notified faculty.`,
        updated.timetableWarning ? "warning" : "success"
      );
      setSelected(updated);
      await load();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusyId(null);
    }
  }

  async function handleModalActionSubmit(e) {
    e.preventDefault();
    if (!selected || !noteInput.trim()) return;
    setBusyId(selected._id);
    try {
      const updated = actionMode === "reject"
        ? await api.rejectAttendancePermission(selected._id, noteInput.trim())
        : await api.requestPermissionClarification(selected._id, noteInput.trim());
      toast(
        actionMode === "reject" ? `Rejected ${updated.requestCode}` : `Clarification requested for ${updated.requestCode}`,
        "success"
      );
      setActionMode(null);
      setNoteInput("");
      setSelected(updated);
      await load();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusyId(null);
    }
  }

  if (loading && !data.hod) return <SkeletonGrid count={4} height={110} />;

  const s = data.summary || {};

  return (
    <div style={{ display: "grid", gap: 18 }}>
      {/* Department banner */}
      <div className="prj-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
        <div>
          <div className="muted" style={{ fontSize: 12 }}>Department HOD Workspace</div>
          <h3 style={{ margin: "2px 0 0" }}>{data.department?.name || "Department"} ({data.department?.code})</h3>
          <div className="muted" style={{ fontSize: 13 }}>{data.hod?.name} · {data.hod?.hodCode}</div>
        </div>
        <span className="pill pill-info">Department-Isolated Access</span>
      </div>

      {/* Overview Cards */}
      <div className="prj-grid-5">
        <div className="prj-stat">
          <div className="prj-stat-label">Total Requests</div>
          <div className="prj-stat-val">{s.total || 0}</div>
        </div>
        <div className="prj-stat">
          <div className="prj-stat-label">Pending Requests</div>
          <div className="prj-stat-val" style={{ color: "var(--amber)" }}>{(s.pending || 0) + (s.clarificationRequired || 0)}</div>
        </div>
        <div className="prj-stat">
          <div className="prj-stat-label">Approved Requests</div>
          <div className="prj-stat-val" style={{ color: "var(--green)" }}>{s.approved || 0}</div>
        </div>
        <div className="prj-stat">
          <div className="prj-stat-label">Rejected Requests</div>
          <div className="prj-stat-val" style={{ color: "var(--coral)" }}>{s.rejected || 0}</div>
        </div>
        <div className="prj-stat">
          <div className="prj-stat-label">Today&apos;s Requests</div>
          <div className="prj-stat-val" style={{ color: "var(--cyan)" }}>{s.today || 0}</div>
        </div>
      </div>

      {/* Controls */}
      <div className="toolbar-row" style={{ flexWrap: "wrap" }}>
        <div className="chips">
          <Chip active={view === "pending"} onClick={() => setView("pending")}>Pending Approvals</Chip>
          <Chip active={view === "all"} onClick={() => setView("all")}>All Department Requests</Chip>
        </div>

        {view === "all" && (
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
            <option value="all">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
            <option value="Clarification Required">Clarification Required</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        )}

        <div className="search-box" style={{ flex: 1, minWidth: 200, maxWidth: 340 }}>
          <span className="search-icon"><Search size={15} /></span>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search roll no, student, category..."
            aria-label="Search requests"
          />
        </div>
      </div>

      {/* Table */}
      <div className="prj-card" style={{ overflowX: "auto" }}>
        {filtered.length === 0 ? (
          <EmptyState icon="✅" title="No matching permission requests" subtitle="Requests from students in your department will appear here." />
        ) : (
          <table className="prj-table">
            <thead>
              <tr>
                <th>Student Roll No</th>
                <th>Student Name</th>
                <th>Department</th>
                <th>Date</th>
                <th>Time</th>
                <th>Category</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item._id}>
                  <td><strong>{item.rollNumber}</strong></td>
                  <td>{item.studentName}</td>
                  <td>{item.departmentCode} · Y{item.academicYear}-{item.section}</td>
                  <td>{item.permissionDate}</td>
                  <td>{item.startTime} – {item.endTime}</td>
                  <td>{item.category}</td>
                  <td><span className={`pill pill-${statusTone(item.status)}`}>{item.status}</span></td>
                  <td>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button type="button" className="btn btn-soft" onClick={() => { setSelected(item); setActionMode(null); }}>
                        <Eye size={13} /> Details
                      </button>
                      {["Pending", "Clarification Required"].includes(item.status) && !item.locked && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={busyId === item._id}
                          onClick={() => handleApprove(item)}
                        >
                          <CheckCircle2 size={13} /> Approve
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Detail / Action Modal */}
      {selected && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Permission request details">
          <div className="modal-card" style={{ maxWidth: 620, maxHeight: "90vh", overflowY: "auto" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <h3 style={{ margin: 0 }}>{selected.requestCode} — {selected.rollNumber}</h3>
              <span className={`pill pill-${statusTone(selected.status)}`}>{selected.status}</span>
            </div>

            <div className="prj-grid-2" style={{ marginTop: 14, fontSize: 13 }}>
              <div><strong>Student:</strong> {selected.studentName}</div>
              <div><strong>Email:</strong> {selected.studentEmail}</div>
              <div><strong>Department:</strong> {selected.departmentCode} (Year {selected.academicYear} · Sec {selected.section})</div>
              <div><strong>Category:</strong> {selected.category}</div>
              <div><strong>Date:</strong> {selected.permissionDate}</div>
              <div><strong>Time Window:</strong> {selected.startTime} – {selected.endTime}</div>
            </div>

            <div style={{ marginTop: 12, fontSize: 13 }}>
              <strong>Reason:</strong>
              <p style={{ margin: "4px 0" }}>{selected.reason}</p>
              {selected.additionalDescription && (
                <>
                  <strong>Additional Description:</strong>
                  <p style={{ margin: "4px 0" }}>{selected.additionalDescription}</p>
                </>
              )}
              {selected.proofFile?.originalName && (
                <div style={{ marginTop: 6 }}>
                  <strong>Uploaded Proof Document:</strong>{" "}
                  <button
                    type="button"
                    className="btn btn-soft"
                    style={{ padding: "4px 10px", fontSize: 12 }}
                    onClick={() => api.downloadAttendanceProof(selected._id, selected.proofFile.originalName)}
                  >
                    <Download size={13} /> Download {selected.proofFile.originalName}
                  </button>
                </div>
              )}
              {selected.documentUrl && (
                <div style={{ marginTop: 6 }}>
                  <strong>Supporting Document URL:</strong>{" "}
                  <a href={selected.documentUrl} target="_blank" rel="noreferrer">{selected.documentUrl}</a>
                </div>
              )}
              {selected.clarificationResponse && (
                <div className="pill pill-info" style={{ marginTop: 8, display: "inline-block" }}>
                  Student Clarification Response: {selected.clarificationResponse}
                </div>
              )}
              {selected.timetableWarning && (
                <div className="admin-error" style={{ marginTop: 8 }}>{selected.timetableWarning}</div>
              )}
            </div>

            {selected.affectedSessions?.length > 0 && (
              <div style={{ marginTop: 14 }}>
                <strong style={{ fontSize: 13 }}>Affected Timetable Sessions ({selected.affectedSessions.length})</strong>
                <div style={{ display: "grid", gap: 6, marginTop: 6 }}>
                  {selected.affectedSessions.map((sess, idx) => (
                    <div key={idx} className="prj-stat" style={{ padding: "8px 10px", fontSize: 12 }}>
                      <strong>{sess.subjectCode} — {sess.subjectName}</strong> · {sess.startTime}–{sess.endTime} · {sess.facultyName} ·{" "}
                      <span className="pill pill-success">{sess.attendanceSyncStatus}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {actionMode && (
              <form onSubmit={handleModalActionSubmit} style={{ marginTop: 14 }}>
                <label className="admin-field">
                  <span>{actionMode === "reject" ? "Rejection Reason (required) *" : "Clarification Note *"}</span>
                  <textarea rows={3} value={noteInput} onChange={(e) => setNoteInput(e.target.value)} required />
                </label>
                <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                  <button type="submit" className="btn btn-primary" disabled={busyId === selected._id}>
                    {actionMode === "reject" ? "Confirm Reject" : "Send Clarification Request"}
                  </button>
                  <button type="button" className="btn btn-soft" onClick={() => setActionMode(null)}>Cancel</button>
                </div>
              </form>
            )}

            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
              {["Pending", "Clarification Required"].includes(selected.status) && !selected.locked && !actionMode ? (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button type="button" className="btn btn-primary" disabled={busyId === selected._id} onClick={() => handleApprove(selected)}>
                    <CheckCircle2 size={14} /> Approve & Auto-Mark Attendance
                  </button>
                  <button type="button" className="btn btn-soft" onClick={() => { setActionMode("clarify"); setNoteInput(""); }}>
                    <MessageSquare size={14} /> Request Clarification
                  </button>
                  <button type="button" className="btn btn-soft" style={{ color: "var(--coral)" }} onClick={() => { setActionMode("reject"); setNoteInput(""); }}>
                    <XCircle size={14} /> Reject
                  </button>
                </div>
              ) : <span className="muted" style={{ fontSize: 12 }}>Decision locked ({selected.status})</span>}
              <button type="button" className="btn btn-soft" onClick={() => { setSelected(null); setActionMode(null); }}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

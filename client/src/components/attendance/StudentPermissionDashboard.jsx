import { useCallback, useEffect, useState } from "react";
import { Calendar, CheckCircle2, Clock, Download, FileText, Paperclip, Send, XCircle } from "lucide-react";
import { api } from "../../api/client.js";
import { useToast } from "../../app/providers/ToastContext.jsx";
import { Chip, EmptyState, SkeletonGrid } from "../common/ui.jsx";

const CATEGORIES = [
  "Medical Permission",
  "Technical Event",
  "Sports Event",
  "University Event",
  "Official College Work",
  "Personal Emergency",
  "Other",
];

const CATEGORY_PROOF_HINTS = {
  "Medical Permission": "Upload medical prescription, hospital slip, or doctor certificate.",
  "Technical Event": "Upload hackathon registration confirmation, invitation letter, or event pass.",
  "Sports Event": "Upload sports selection letter, tournament schedule, or coach authorization.",
  "University Event": "Upload university event circular, participation pass, or coordinator letter.",
  "Official College Work": "Upload faculty/department authorization letter or official duty slip.",
  "Personal Emergency": "Upload supporting emergency document or parent/guardian authorization.",
  Other: "Upload a valid supporting proof document (PDF, image, or DOC) or document link.",
};

function statusTone(status) {
  if (status === "Approved") return "success";
  if (status === "Rejected" || status === "Cancelled") return "danger";
  if (status === "Clarification Required") return "warning";
  return "info";
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export default function StudentPermissionDashboard() {
  const { toast } = useToast();
  const [tab, setTab] = useState("apply");
  const [profile, setProfile] = useState(null);
  const [requests, setRequests] = useState([]);
  const [summary, setSummary] = useState({ total: 0, pending: 0, approved: 0, rejected: 0 });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [clarifyTarget, setClarifyTarget] = useState(null);
  const [clarifyReply, setClarifyReply] = useState("");

  const [form, setForm] = useState({
    permissionDate: todayIso(),
    startTime: "10:00",
    endTime: "13:00",
    category: "Technical Event",
    reason: "",
    documentUrl: "",
    proofFile: null,
    additionalDescription: "",
  });
  const [uploadingProof, setUploadingProof] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [me, my] = await Promise.all([
        api.getAttendanceStudentProfile(),
        api.getMyAttendancePermissions(),
      ]);
      setProfile(me);
      setRequests(my.items || []);
      setSummary(my.summary || { total: 0, pending: 0, approved: 0, rejected: 0 });
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleProofFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProof(true);
    try {
      const uploaded = await api.uploadAttendanceProof(file);
      setForm((prev) => ({ ...prev, proofFile: uploaded }));
      toast(`Proof attached: ${uploaded.originalName}`, "success");
    } catch (err) {
      toast(err.message, "error");
      e.target.value = "";
    } finally {
      setUploadingProof(false);
    }
  }

  function validateForm(e) {
    e.preventDefault();
    if (!form.permissionDate) return toast("Please select a permission date", "error");
    if (form.startTime >= form.endTime) return toast("End time must be after start time", "error");
    if (!form.reason.trim() || form.reason.trim().length < 3) return toast("Please enter a valid reason", "error");
    if (!form.proofFile && !form.documentUrl.trim()) {
      return toast("Please upload a valid supporting proof document or provide a document URL", "error");
    }
    setConfirmOpen(true);
  }

  async function submitConfirmed() {
    setConfirmOpen(false);
    setSubmitting(true);
    try {
      const created = await api.createAttendancePermission({
        permissionDate: form.permissionDate,
        startTime: form.startTime,
        endTime: form.endTime,
        category: form.category,
        reason: form.reason.trim(),
        documentUrl: form.documentUrl.trim() || "",
        ...(form.proofFile ? { proofFile: form.proofFile } : {}),
        additionalDescription: form.additionalDescription.trim() || undefined,
      });
      toast(`Request ${created.requestCode} submitted to ${created.departmentCode} HOD`, "success");
      setForm((prev) => ({ ...prev, reason: "", documentUrl: "", proofFile: null, additionalDescription: "" }));
      await loadData();
      setTab("requests");
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleClarifySubmit(e) {
    e.preventDefault();
    if (!clarifyTarget || !clarifyReply.trim()) return;
    try {
      await api.respondPermissionClarification(clarifyTarget._id, clarifyReply.trim());
      toast("Clarification response sent to HOD", "success");
      setClarifyTarget(null);
      setClarifyReply("");
      await loadData();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function handleCancel(item) {
    try {
      await api.cancelAttendancePermission(item._id);
      toast(`Request ${item.requestCode} cancelled`, "success");
      await loadData();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  if (loading && !profile) return <SkeletonGrid count={4} height={120} />;

  return (
    <div style={{ display: "grid", gap: 18 }}>
      {/* Overview Cards */}
      <div className="prj-grid-4">
        <div className="prj-stat">
          <div className="prj-stat-label">Total Requests</div>
          <div className="prj-stat-val">{summary.total}</div>
        </div>
        <div className="prj-stat">
          <div className="prj-stat-label">Approved</div>
          <div className="prj-stat-val" style={{ color: "var(--green)" }}>{summary.approved}</div>
        </div>
        <div className="prj-stat">
          <div className="prj-stat-label">Pending / Review</div>
          <div className="prj-stat-val" style={{ color: "var(--cyan)" }}>{(summary.pending || 0) + (summary.clarificationRequired || 0)}</div>
        </div>
        <div className="prj-stat">
          <div className="prj-stat-label">Rejected</div>
          <div className="prj-stat-val" style={{ color: "var(--coral)" }}>{summary.rejected}</div>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="chips">
        <Chip active={tab === "apply"} onClick={() => setTab("apply")}>Apply for Permission</Chip>
        <Chip active={tab === "requests"} onClick={() => setTab("requests")}>My Permission Requests ({requests.length})</Chip>
        <Chip active={tab === "history"} onClick={() => setTab("history")}>Permission History</Chip>
      </div>

      {/* A. Apply for Permission */}
      {tab === "apply" && profile && (
        <div className="prj-card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 14 }}>
            <div>
              <h3 style={{ margin: 0 }}>Apply for Attendance Permission</h3>
              <p className="muted" style={{ margin: "2px 0 0", fontSize: 13 }}>
                Department is automatically identified from your registered roll number ({profile.rollNumber}) and routed to your {profile.departmentCode} HOD.
              </p>
            </div>
            <span className="pill pill-info">{profile.departmentName}</span>
          </div>

          {/* Auto-populated student identity */}
          <div className="prj-grid-3" style={{ marginBottom: 16 }}>
            <div className="prj-stat">
              <div className="prj-stat-label">Student Name</div>
              <div style={{ fontWeight: 700 }}>{profile.name}</div>
            </div>
            <div className="prj-stat">
              <div className="prj-stat-label">Roll Number (Auto-Parsed)</div>
              <div style={{ fontWeight: 700 }}>{profile.rollNumber} · {profile.parsedRoll?.degree} ({profile.parsedRoll?.admissionYear})</div>
            </div>
            <div className="prj-stat">
              <div className="prj-stat-label">Department & Section</div>
              <div style={{ fontWeight: 700 }}>{profile.departmentCode} · Year {profile.academicYear} · Sec {profile.section}</div>
            </div>
            <div className="prj-stat">
              <div className="prj-stat-label">College Email</div>
              <div style={{ fontWeight: 600, fontSize: 13 }}>{profile.email}</div>
            </div>
          </div>

          <form onSubmit={validateForm} style={{ display: "grid", gap: 14 }}>
            <div className="prj-grid-3">
              <label className="admin-field">
                <span>Permission Date *</span>
                <input
                  type="date"
                  value={form.permissionDate}
                  onChange={(e) => setForm({ ...form, permissionDate: e.target.value })}
                  required
                />
              </label>
              <label className="admin-field">
                <span>From Time *</span>
                <input
                  type="time"
                  value={form.startTime}
                  onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                  required
                />
              </label>
              <label className="admin-field">
                <span>To Time *</span>
                <input
                  type="time"
                  value={form.endTime}
                  onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                  required
                />
              </label>
            </div>

            <div className="prj-grid-2">
              <label className="admin-field">
                <span>Permission Category *</span>
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <label className="admin-field">
                <span>Supporting Document URL (or upload file below) *</span>
                <input
                  type="url"
                  value={form.documentUrl}
                  onChange={(e) => setForm({ ...form, documentUrl: e.target.value })}
                  placeholder="https://drive.google.com/..."
                />
              </label>
            </div>

            <div className="prj-stat" style={{ padding: 12 }}>
              <label className="admin-field">
                <span>
                  <Paperclip size={14} style={{ verticalAlign: "middle" }} /> Upload Valid Proof Document (PDF, PNG, JPG, DOC/DOCX, max 10 MB) *
                </span>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                  onChange={handleProofFileChange}
                  disabled={uploadingProof}
                />
              </label>
              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                {CATEGORY_PROOF_HINTS[form.category]}
              </div>
              {uploadingProof && <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Uploading proof...</div>}
              {form.proofFile && (
                <div className="pill pill-success" style={{ marginTop: 6, display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <CheckCircle2 size={13} /> Attached: {form.proofFile.originalName} ({Math.round(form.proofFile.sizeBytes / 1024)} KB)
                </div>
              )}
            </div>

            <label className="admin-field">
              <span>Reason for Permission *</span>
              <input
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
                placeholder="e.g., Participating in National Hackathon representing AIKYA"
                required
              />
            </label>

            <label className="admin-field">
              <span>Additional Description (optional)</span>
              <textarea
                rows={3}
                value={form.additionalDescription}
                onChange={(e) => setForm({ ...form, additionalDescription: e.target.value })}
                placeholder="Any venue or coordinator details for HOD verification..."
              />
            </label>

            <div>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                <Send size={15} /> {submitting ? "Submitting..." : "Submit Permission Request"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* B & C. My Requests / History */}
      {(tab === "requests" || tab === "history") && (
        <div className="prj-card">
          <h3 style={{ marginTop: 0 }}>{tab === "requests" ? "My Permission Requests" : "Permission History"}</h3>
          {requests.length === 0 ? (
            <EmptyState icon="📋" title="No permission requests yet" subtitle="Submit a permission request from the Apply tab." />
          ) : (
            <div style={{ display: "grid", gap: 12 }}>
              {requests.map((item) => (
                <div key={item._id} className="rich-card" style={{ padding: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 15 }}>
                        {item.requestCode} · {item.category}
                      </div>
                      <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>
                        <Calendar size={13} style={{ verticalAlign: "middle" }} /> {item.permissionDate} · <Clock size={13} style={{ verticalAlign: "middle" }} /> {item.startTime} – {item.endTime} · Dept: {item.departmentCode}
                      </div>
                    </div>
                    <span className={`pill pill-${statusTone(item.status)}`}>{item.status}</span>
                  </div>

                  <p style={{ margin: "10px 0 6px", fontSize: 14 }}>{item.reason}</p>
                  {item.hodName && (
                    <div className="muted" style={{ fontSize: 12 }}>
                      Reviewed by: <strong>{item.hodName}</strong>
                      {item.approvedAt ? ` on ${new Date(item.approvedAt).toLocaleString("en-IN")}` : ""}
                    </div>
                  )}
                  {item.rejectionReason && (
                    <div className="admin-error" style={{ marginTop: 8 }}>
                      Rejection Reason: {item.rejectionReason}
                    </div>
                  )}
                  {item.clarificationNote && (
                    <div className="pill pill-warning" style={{ marginTop: 8, display: "inline-block" }}>
                      HOD Clarification: {item.clarificationNote}
                    </div>
                  )}
                  {item.timetableWarning && (
                    <div className="muted" style={{ fontSize: 12, marginTop: 6, color: "var(--amber)" }}>
                      Note: {item.timetableWarning}
                    </div>
                  )}

                  {item.affectedSessions?.length > 0 && (
                    <div style={{ marginTop: 10, fontSize: 12 }}>
                      <strong>Auto-Updated Classes ({item.affectedSessions.length}):</strong>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
                        {item.affectedSessions.map((s, idx) => (
                          <span key={idx} className="pill pill-success">
                            <CheckCircle2 size={12} /> {s.subjectName} ({s.startTime}–{s.endTime}) · {s.facultyName}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                    {item.status === "Clarification Required" && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => { setClarifyTarget(item); setClarifyReply(""); }}
                      >
                        <FileText size={14} /> Respond to Clarification
                      </button>
                    )}
                    {["Pending", "Clarification Required"].includes(item.status) && (
                      <button type="button" className="btn btn-soft" onClick={() => handleCancel(item)}>
                        <XCircle size={14} /> Cancel Request
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Confirm permission submission">
          <div className="modal-card" style={{ maxWidth: 460 }}>
            <h3 style={{ marginTop: 0 }}>Confirm Permission Submission</h3>
            <p className="muted" style={{ fontSize: 13 }}>
              Your request will be routed automatically to the <strong>{profile?.departmentCode} HOD</strong>.
            </p>
            <div style={{ display: "grid", gap: 6, fontSize: 13, marginBottom: 16 }}>
              <div><strong>Roll No:</strong> {profile?.rollNumber}</div>
              <div><strong>Date:</strong> {form.permissionDate}</div>
              <div><strong>Time:</strong> {form.startTime} – {form.endTime}</div>
              <div><strong>Category:</strong> {form.category}</div>
              <div><strong>Reason:</strong> {form.reason}</div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn btn-soft" onClick={() => setConfirmOpen(false)}>Edit</button>
              <button type="button" className="btn btn-primary" onClick={submitConfirmed}>Confirm & Submit</button>
            </div>
          </div>
        </div>
      )}

      {/* Clarification Response Dialog */}
      {clarifyTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Respond to HOD clarification">
          <form className="modal-card" style={{ maxWidth: 460 }} onSubmit={handleClarifySubmit}>
            <h3 style={{ marginTop: 0 }}>Respond to Clarification ({clarifyTarget.requestCode})</h3>
            <p className="muted" style={{ fontSize: 13 }}>HOD asked: {clarifyTarget.clarificationNote}</p>
            <label className="admin-field">
              <span>Your Response *</span>
              <textarea rows={3} value={clarifyReply} onChange={(e) => setClarifyReply(e.target.value)} required />
            </label>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 }}>
              <button type="button" className="btn btn-soft" onClick={() => setClarifyTarget(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Send Response</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

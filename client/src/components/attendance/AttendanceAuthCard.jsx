import { useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { useAuth } from "../../app/providers/AuthContext.jsx";
import { useToast } from "../../app/providers/ToastContext.jsx";

export default function AttendanceAuthCard() {
  const { login } = useAuth();
  const { toast } = useToast();
  const [mode, setMode] = useState("student");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const isDevServer = typeof __AIKYA_DEV_SERVER__ !== "undefined" && __AIKYA_DEV_SERVER__;
  const devQuickProfiles = isDevServer
    ? [
        { label: "AIML 24B11AI016", mode: "student", username: "24B11AI016", pass: "24B11AI016" },
        { label: "CSE 24B11CS023", mode: "student", username: "24B11CS023", pass: "24B11CS023" },
        { label: "ECE 24B11EC001", mode: "student", username: "24B11EC001", pass: "Aikya#24B11EC001" },
        { label: "AIML HOD", mode: "hod", username: "hod.ai@adityauniversity.in", pass: "Hod@AI#2026!" },
        { label: "CSE HOD", mode: "hod", username: "hod.cs@adityauniversity.in", pass: "Hod@CS#2026!" },
        { label: "AIML Faculty", mode: "faculty", username: "demo.faculty.ai2@adityauniversity.in", pass: "Fac@AI2#2026!" },
      ]
    : [];

  function fillQuickProfile(profile) {
    setMode(profile.mode);
    setUsername(profile.username);
    setPassword(profile.pass);
    setError("");
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      const data = await login(username.trim(), password, mode);
      toast(`Signed in as ${data.name || data.username}`, "success");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="admin-login-wrap" style={{ paddingTop: 28 }}>
      <form className="admin-login" style={{ maxWidth: 480 }} onSubmit={handleSubmit}>
        <div className="prj-inline">
          <span className="rc-avatar"><ClipboardCheck size={22} /></span>
          <div>
            <h2 style={{ margin: 0 }}>AIKYA Attendance Permission Sign In</h2>
            <p className="muted" style={{ margin: "2px 0 0", fontSize: 13 }}>
              Access Student Permission, HOD Approvals, Faculty Attendance, or Admin Management.
            </p>
          </div>
        </div>

        <div className="faculty-role-switch" style={{ flexWrap: "wrap" }}>
          <button type="button" className={mode === "student" ? "active" : ""} onClick={() => { setMode("student"); setError(""); }}>
            Student
          </button>
          <button type="button" className={mode === "hod" ? "active" : ""} onClick={() => { setMode("hod"); setError(""); }}>
            HOD
          </button>
          <button type="button" className={mode === "faculty" ? "active" : ""} onClick={() => { setMode("faculty"); setError(""); }}>
            Faculty
          </button>
          <button type="button" className={mode === "admin" ? "active" : ""} onClick={() => { setMode("admin"); setError(""); }}>
            Admin
          </button>
        </div>

        <label className="admin-field">
          <span>
            {mode === "student"
              ? "Roll number or student email"
              : mode === "hod"
                ? "HOD email or HOD ID"
                : mode === "admin"
                  ? "Admin username"
                  : "Faculty email"}
          </span>
          <input
            name="username"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            placeholder={
              mode === "student"
                ? "24B11AI016"
                : mode === "hod"
                  ? "hod.ai@adityauniversity.in"
                  : mode === "admin"
                    ? "admin"
                    : "demo.faculty.ai2@adityauniversity.in"
            }
          />
        </label>

        <label className="admin-field">
          <span>Password</span>
          <input
            name="password"
            autoComplete="current-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>

        {error && <div className="admin-error" role="alert">{error}</div>}

        <button type="submit" className="btn btn-primary" disabled={loading}>
          {loading ? "Signing in..." : `Sign in as ${mode.toUpperCase()}`}
        </button>

        {devQuickProfiles.length > 0 && (
          <div style={{ marginTop: 10 }}>
            <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>Demo quick-fill (dev mode):</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {devQuickProfiles.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className="btn btn-soft"
                  style={{ fontSize: 11, padding: "4px 8px" }}
                  onClick={() => fillQuickProfile(p)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </form>
    </div>
  );
}

const BASE_URL = (import.meta.env.VITE_API_URL || "/api").replace(/\/+$/, "");

const TOKEN_KEY = "aikya_token";

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

async function request(path, options = {}, withHeaders = false) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  const token = getToken();
  if (token && !headers.Authorization) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, { ...options, headers });
  } catch (error) {
    if (error.name === "AbortError" || options.signal?.aborted) throw error;
    throw new Error("Cannot reach the campus API. Check that the backend is running and its database connection is configured.");
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const err = new Error(typeof body?.error === "string" ? body.error : `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  if (["POST", "PUT", "DELETE"].includes(options.method) && typeof window !== "undefined") {
    const key = ({ poi: "pois", shops: "pois", faculty: "faculty", departments: "departments", buses: "buses", events: "events" })[path.split("/")[1]];
    if (key && !path.endsWith("/feedback")) window.dispatchEvent(new CustomEvent("aikya:collections-changed", { detail: key }));
  }
  return withHeaders ? { data, headers: res.headers } : data;
}

async function collection(path, privateView = false) {
  const records = [];
  // Keep the existing array API for every page while following bounded pages.
  for (let page = 1; page <= 100; page += 1) {
    const { data, headers } = await request(`${path}?page=${page}&limit=200${privateView ? "&view=private" : ""}`, {}, true);
    if (!Array.isArray(data)) throw new Error("Invalid collection response");
    records.push(...data);
    if (headers.get("X-Has-More") !== "true") return records;
  }
  throw new Error("Collection exceeds the browsing limit; use a bounded search");
}

async function paged(path, signal) {
  const { data, headers } = await request(path, { signal }, true);
  if (!Array.isArray(data)) throw new Error("Invalid collection response");
  return { data, hasMore: headers.get("X-Has-More") === "true" };
}

async function uploadMultipart(path, formData) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, { method: "POST", headers, body: formData });
  } catch {
    throw new Error("Cannot reach the campus API. Check that the backend is running.");
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const err = new Error(typeof body?.error === "string" ? body.error : `Upload failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

async function downloadFile(path, fallbackFilename) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, { headers });
  } catch {
    throw new Error("Cannot reach the campus API to download file.");
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(typeof body?.error === "string" ? body.error : `Download failed (${res.status})`);
  }
  const blob = await res.blob();
  const disposition = res.headers.get("Content-Disposition") || "";
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match?.[1] || fallbackFilename || "download";
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const api = {
  campusMap: signal => request("/map/layout", { signal }),
  notifications: (page = 1, signal) => request(`/notifications?page=${page}&limit=20`, { signal }),
  readNotification: (id, read) => request(`/notifications/${id}/read`, { method: "PUT", body: JSON.stringify({ read }) }),
  adminNotifications: (page = 1) => request(`/notifications/admin?page=${page}&limit=20`),
  saveNotification: (id, body) => request(`/notifications/admin${id ? `/${id}` : ""}`, { method: id ? "PUT" : "POST", body: JSON.stringify(body) }),
  cancelNotification: id => request(`/notifications/admin/${id}/cancel`, { method: "POST", body: "{}" }),
  notificationDeliveries: id => request(`/notifications/admin/${id}/deliveries`),
  pushConfig: () => request("/notifications/push/config"),
  subscribePush: body => request("/notifications/push/subscribe", { method: "POST", body: JSON.stringify(body) }),
  unsubscribePush: body => request("/notifications/push/unsubscribe", { method: "POST", body: JSON.stringify(body) }),
  trackingStatus: signal => request("/bus-tracking/status", { signal }),
  liveBuses: (params = {}, signal) => request(`/bus-tracking/live?${new URLSearchParams(params)}`, { signal }),
  trackingDevices: (page = 1) => request(`/bus-tracking/devices?page=${page}&limit=20`),
  trackingTrips: (page = 1) => request(`/bus-tracking/trips?page=${page}&limit=20`),
  authorizeBusDevice: body => request("/bus-tracking/devices", { method: "POST", body: JSON.stringify(body) }),
  revokeBusDevice: id => request(`/bus-tracking/devices/${id}`, { method: "PUT", body: JSON.stringify({ enabled: false }) }),
  driverSession: body => request("/bus-tracking/devices/session", { method: "POST", body: JSON.stringify(body) }),
  refreshDriverSession: token => request("/bus-tracking/devices/session/refresh", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: "{}" }),
  driverCurrentTrip: token => request("/bus-tracking/trips/current", { headers: { Authorization: `Bearer ${token}` } }),
  startBusTrip: token => request("/bus-tracking/trips", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify({ consent: true }) }),
  endBusTrip: (id, token, keepalive = false) => request(`/bus-tracking/trips/${id}/end`, { method: "POST", keepalive, headers: { Authorization: `Bearer ${token}` }, body: "{}" }),
  sendBusLocation: (id, fix, token, signal) => request(`/bus-tracking/trips/${id}/locations`, { method: "POST", signal, headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(fix) }),
  shopOwnerAssignment: id => request(`/shops/${id}/owner`),
  shopPage: (params = {}, signal) => paged(`/shops?${new URLSearchParams(params)}`, signal),
  shopOwners: (page = 1) => paged(`/shop-owners?page=${page}&limit=30`),
  shopReports: (page = 1) => paged(`/shop-feedback?page=${page}&limit=30`),
  registerShopOwner: data => request("/shop-owners/register", { method: "POST", body: JSON.stringify(data) }),
  getDepartments: (privateView = false) => collection("/departments", privateView),
  getFaculty: (privateView = false) => collection("/faculty", privateView),
  getPOIs: (privateView = false) => collection("/poi", privateView),
  getBuses: (privateView = false) => collection("/buses", privateView),
  getEvents: (privateView = false) => collection("/events", privateView),
  getFacultyProfile: (id) => request(`/faculty/${id}?view=private`),
  sendChatMessage: (message, allowExternalAI = true, signal, serviceContext) =>
    request("/chat", {
      method: "POST",
      signal,
      body: JSON.stringify({
        message,
        allowExternalAI,
        ...(serviceContext ? { serviceContext } : {}),
      }),
    }),
  getAnalytics: () => request("/chat/analytics"),

  // Auth
  login: (username, password, accountType) =>
    request(accountType === "shop_owner" ? "/auth/shop-owner/login" : "/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password, ...(accountType && accountType !== "shop_owner" ? { accountType } : {}) }),
    }),
  me: () => request("/auth/me"),

  // Project Management System
  projectAdminCatalog: () => request("/projects/admin/catalog"),
  projectAdminOverview: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v));
    return request(`/projects/admin/overview${qs.toString() ? `?${qs}` : ""}`);
  },
  exportProjectOverview: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v));
    return downloadFile(`/projects/admin/export${qs.toString() ? `?${qs}` : ""}`, "AIKYA_Academic_Projects_Report.xlsx");
  },
  createAcademicYear: (body) => request("/projects/admin/academic-years", { method: "POST", body: JSON.stringify(body) }),
  createSemester: (body) => request("/projects/admin/semesters", { method: "POST", body: JSON.stringify(body) }),
  createClassSection: (body) => request("/projects/admin/class-sections", { method: "POST", body: JSON.stringify(body) }),
  createSubject: (body) => request("/projects/admin/subjects", { method: "POST", body: JSON.stringify(body) }),
  createStudent: (body) => request("/projects/admin/students", { method: "POST", body: JSON.stringify(body) }),
  bulkCreateStudents: (body) => request("/projects/admin/students/bulk", { method: "POST", body: JSON.stringify(body) }),
  updateStudent: (id, body) => request(`/projects/admin/students/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  createSubjectAssignment: (body) => request("/projects/admin/assignments", { method: "POST", body: JSON.stringify(body) }),
  setCoordinatorScope: (facultyId, body) => request(`/projects/admin/faculty/${facultyId}/coordinator`, { method: "PUT", body: JSON.stringify(body) }),

  projectFacultyDashboard: () => request("/projects/faculty/dashboard"),
  projectStudentDashboard: () => request("/projects/student/dashboard"),
  projectWorkspace: (assignmentId) => request(`/projects/assignments/${assignmentId}/workspace`),

  createProblemStatement: (body) => request("/projects/problem-statements", { method: "POST", body: JSON.stringify(body) }),
  updateProblemStatement: (id, body) => request(`/projects/problem-statements/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  deleteProblemStatement: (id) => request(`/projects/problem-statements/${id}`, { method: "DELETE" }),

  createProjectTeam: (body) => request("/projects/teams", { method: "POST", body: JSON.stringify(body) }),
  getProjectTeam: (id) => request(`/projects/teams/${id}`),
  inviteToTeam: (teamId, body) => request(`/projects/teams/${teamId}/invite`, { method: "POST", body: JSON.stringify(body) }),
  respondTeamInvitation: (invId, action) => request(`/projects/invitations/${invId}/respond`, { method: "POST", body: JSON.stringify({ action }) }),
  selectTeamProblem: (teamId, body) => request(`/projects/teams/${teamId}/select-problem`, { method: "POST", body: JSON.stringify(body) }),
  reviewTeamProblem: (teamId, body) => request(`/projects/teams/${teamId}/problem-review`, { method: "POST", body: JSON.stringify(body) }),
  facultyUpdateTeam: (teamId, body) => request(`/projects/teams/${teamId}/faculty`, { method: "PUT", body: JSON.stringify(body) }),

  submitProjectLinks: (teamId, body) => request(`/projects/teams/${teamId}/submissions`, { method: "POST", body: JSON.stringify(body) }),
  uploadProjectSubmission: (teamId, formData) => uploadMultipart(`/projects/teams/${teamId}/submissions/upload`, formData),
  updateSubmissionStatus: (subId, body) => request(`/projects/submissions/${subId}/status`, { method: "PUT", body: JSON.stringify(body) }),
  downloadSubmissionFile: (subId, fileId, filename) => downloadFile(`/projects/submissions/${subId}/files/${fileId}`, filename),

  getReviewConfigs: (assignmentId) => request(`/projects/assignments/${assignmentId}/reviews/config`),
  updateReviewConfig: (assignmentId, stage, body) => request(`/projects/assignments/${assignmentId}/reviews/config/${stage}`, { method: "PUT", body: JSON.stringify(body) }),
  getReviewMatrix: (assignmentId) => request(`/projects/assignments/${assignmentId}/reviews/matrix`),
  createScheduleSlots: (body) => request("/projects/schedules", { method: "POST", body: JSON.stringify(body) }),
  updateScheduleSlot: (id, body) => request(`/projects/schedules/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  getTeamReviewDetail: (teamId, stage) => request(`/projects/teams/${teamId}/reviews/${stage}`),
  saveReviewEvaluation: (teamId, stage, body) => request(`/projects/teams/${teamId}/reviews/${stage}/evaluate`, { method: "PUT", body: JSON.stringify(body) }),
  saveStudentMarks: (teamId, body) => request(`/projects/teams/${teamId}/marks`, { method: "PUT", body: JSON.stringify(body) }),
  publishStudentMarks: (teamId, body) => request(`/projects/teams/${teamId}/marks/publish`, { method: "POST", body: JSON.stringify(body) }),
  exportSubjectMarksheet: (assignmentId, filename) => downloadFile(`/projects/assignments/${assignmentId}/export`, filename || "AIKYA_Marksheet.xlsx"),

  addProjectFeedback: (body) => request("/projects/feedback", { method: "POST", body: JSON.stringify(body) }),
  createConsultation: (body) => request("/projects/consultations", { method: "POST", body: JSON.stringify(body) }),
  replyConsultation: (id, body) => request(`/projects/consultations/${id}/reply`, { method: "PUT", body: JSON.stringify(body) }),

  // Hostels (fees, rules, food timings/menu, parent/visitor accommodation bookings)
  getHostelOverview: () => request("/hostels/overview"),
  updateHostelProfile: (body) => request("/hostels/profile", { method: "PUT", body: JSON.stringify(body) }),
  createHostelBooking: (body) => request("/hostels/bookings", { method: "POST", body: JSON.stringify(body) }),
  lookupHostelBooking: (referenceCode, phone) =>
    request(`/hostels/bookings/lookup?referenceCode=${encodeURIComponent(referenceCode)}&phone=${encodeURIComponent(phone)}`),
  getHostelBookings: (status) =>
    request(`/hostels/bookings${status ? `?status=${encodeURIComponent(status)}` : ""}`),
  updateHostelBookingStatus: (id, body) =>
    request(`/hostels/bookings/${id}`, { method: "PUT", body: JSON.stringify(body) }),

  // Faculty self-service (timetable + free time)
  getFacultyTimetable: (id) => request(`/faculty/${id}/timetable`),
  updateFacultyTimetable: (id, timetable, onLeave) =>
    request(`/faculty/${id}/timetable`, { method: "PUT", body: JSON.stringify({ timetable, onLeave }) }),

  // Smart Attendance Permission & Automated Attendance System
  getAttendanceStudentProfile: () => request("/attendance-permissions/me"),
  uploadAttendanceProof: (file) => {
    const fd = new FormData();
    fd.append("proof", file);
    return uploadMultipart("/attendance-permissions/upload-proof", fd);
  },
  downloadAttendanceProof: (id, filename) => downloadFile(`/attendance-permissions/${id}/proof`, filename || "permission-proof"),
  createAttendancePermission: (body) => request("/attendance-permissions", { method: "POST", body: JSON.stringify(body) }),
  getMyAttendancePermissions: () => request("/attendance-permissions/my-requests"),
  getAttendancePermissionHistory: () => request("/attendance-permissions/history"),
  getAttendancePermissionDetail: (id) => request(`/attendance-permissions/${id}`),
  respondPermissionClarification: (id, clarificationResponse) =>
    request(`/attendance-permissions/${id}/clarification-response`, { method: "PATCH", body: JSON.stringify({ clarificationResponse }) }),
  cancelAttendancePermission: (id) =>
    request(`/attendance-permissions/${id}/cancel`, { method: "PATCH", body: JSON.stringify({}) }),

  getHodPendingPermissions: () => request("/attendance-permissions/hod/pending"),
  getHodAllPermissions: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v && v !== "all")).toString();
    return request(`/attendance-permissions/hod/all${qs ? `?${qs}` : ""}`);
  },
  approveAttendancePermission: (id) =>
    request(`/attendance-permissions/${id}/approve`, { method: "PATCH", body: JSON.stringify({}) }),
  rejectAttendancePermission: (id, rejectionReason) =>
    request(`/attendance-permissions/${id}/reject`, { method: "PATCH", body: JSON.stringify({ rejectionReason }) }),
  requestPermissionClarification: (id, clarificationNote) =>
    request(`/attendance-permissions/${id}/clarification`, { method: "PATCH", body: JSON.stringify({ clarificationNote }) }),

  getFacultyAttendanceTimetable: () => request("/attendance-permissions/faculty/timetable"),
  getFacultyTodayPermissions: () => request("/attendance-permissions/faculty/today"),
  getFacultyUpcomingPermissions: () => request("/attendance-permissions/faculty/upcoming"),
  getFacultyHistoryPermissions: () => request("/attendance-permissions/faculty/history"),

  getAttendanceSessions: (date) => request(`/attendance/sessions${date ? `?date=${encodeURIComponent(date)}` : ""}`),
  openAttendanceSession: (timetableSlotId, sessionDate) =>
    request("/attendance/sessions/open", { method: "POST", body: JSON.stringify({ timetableSlotId, sessionDate }) }),
  getAttendanceSession: (sessionId) => request(`/attendance/sessions/${sessionId}`),
  saveAttendanceRecords: (sessionId, records) =>
    request(`/attendance/sessions/${sessionId}/records`, { method: "POST", body: JSON.stringify({ records }) }),
  finalizeAttendanceSession: (sessionId) =>
    request(`/attendance/sessions/${sessionId}/finalize`, { method: "POST", body: JSON.stringify({}) }),
  verifyRetrospectiveAttendance: (sessionId, body) =>
    request(`/attendance/sessions/${sessionId}/retrospective-verify`, { method: "POST", body: JSON.stringify(body) }),

  getAdminPermissionAnalytics: () => request("/attendance-permissions/admin/analytics"),
  getAdminAllPermissions: (params = {}) => {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v && v !== "all")).toString();
    return request(`/attendance-permissions/admin/all${qs ? `?${qs}` : ""}`);
  },
  getAdminAttendanceConfig: () => request("/attendance-permissions/admin/config"),
  saveDepartmentRollConfig: (body) =>
    request("/attendance-permissions/admin/roll-configs", { method: "POST", body: JSON.stringify(body) }),
  saveDepartmentHod: (body) =>
    request("/attendance-permissions/admin/hods", { method: "POST", body: JSON.stringify(body) }),
  saveTimetableSlot: (body) =>
    request("/attendance-permissions/admin/timetable-slots", { method: "POST", body: JSON.stringify(body) }),

  // Admin mutations (writes require admin token)
  create: (resource, data) =>
    request(`/${resource}`, { method: "POST", body: JSON.stringify(data) }),
  update: (resource, id, data) =>
    request(`/${resource}/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  remove: (resource, id) => request(`/${resource}/${id}`, { method: "DELETE" }),
};

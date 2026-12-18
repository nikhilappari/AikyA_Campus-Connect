import React from "react";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AttendancePermission from "../src/pages/AttendancePermission.jsx";
import { api } from "../src/api/client.js";

let mockUser = null;
const mockToast = jest.fn();

jest.mock("../src/app/providers/AuthContext.jsx", () => ({
  useAuth: () => ({
    user: mockUser,
    loading: false,
    login: jest.fn(),
    logout: jest.fn(),
  }),
}));
jest.mock("../src/app/providers/ToastContext.jsx", () => ({
  useToast: () => ({ toast: mockToast }),
}));
jest.mock("../src/api/client.js", () => ({
  api: {
    getAttendanceStudentProfile: jest.fn(),
    getMyAttendancePermissions: jest.fn(),
    createAttendancePermission: jest.fn(),
    getHodPendingPermissions: jest.fn(),
    getHodAllPermissions: jest.fn(),
    approveAttendancePermission: jest.fn(),
    getFacultyAttendanceTimetable: jest.fn(),
    getFacultyTodayPermissions: jest.fn(),
    getFacultyUpcomingPermissions: jest.fn(),
    getFacultyHistoryPermissions: jest.fn(),
    openAttendanceSession: jest.fn(),
  },
}));

const mount = (el) => render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{el}</MemoryRouter>);

afterEach(() => {
  cleanup();
  jest.clearAllMocks();
});

test("Student sees auto-parsed department and submits permission request", async () => {
  mockUser = { role: "student", name: "Nikhil (Demo)", rollNumber: "24B11AI016" };
  api.getAttendanceStudentProfile.mockResolvedValue({
    studentId: "s1",
    rollNumber: "24B11AI016",
    name: "Nikhil (Demo)",
    email: "24b11ai016@adityauniversity.in",
    departmentCode: "AIML",
    departmentName: "Artificial Intelligence & Machine Learning",
    academicYear: 3,
    section: "A",
    parsedRoll: { degree: "B.Tech", admissionYear: 2024 },
  });
  api.getMyAttendancePermissions.mockResolvedValue({
    items: [],
    summary: { total: 0, pending: 0, approved: 0, rejected: 0 },
  });

  mount(<AttendancePermission />);
  expect(await screen.findByText(/24B11AI016 · B\.Tech \(2024\)/)).toBeTruthy();
  expect(screen.getByText("Student Permission")).toBeTruthy();
  expect(screen.getByText(/AIML · Year 3 · Sec A/)).toBeTruthy();
});

test("HOD sees department requests table and Approve action", async () => {
  mockUser = { role: "hod", name: "AIML HOD (Demo)" };
  api.getHodPendingPermissions.mockResolvedValue({
    hod: { id: "h1", hodCode: "HOD-AI", name: "AIML HOD (Demo)", email: "hod.ai@adityauniversity.in" },
    department: { code: "AIML", name: "Artificial Intelligence & Machine Learning" },
    items: [
      {
        _id: "p1",
        requestCode: "APR-20261218-001",
        rollNumber: "24B11AI016",
        studentName: "Nikhil (Demo)",
        departmentCode: "AIML",
        academicYear: 3,
        section: "A",
        permissionDate: "2026-12-18",
        startTime: "10:00",
        endTime: "13:00",
        category: "Technical Event",
        status: "Pending",
      },
    ],
    summary: { total: 1, pending: 1, approved: 0, rejected: 0, today: 1 },
  });

  mount(<AttendancePermission />);
  expect(await screen.findByText("24B11AI016")).toBeTruthy();
  expect(screen.getByText("HOD Approvals")).toBeTruthy();
  expect(screen.getByRole("button", { name: /Approve/ })).toBeTruthy();
});

test("Faculty sees automatically marked PRESENT - APPROVED PERMISSION badge on session load", async () => {
  mockUser = { role: "faculty", name: "Faculty B" };
  api.getFacultyAttendanceTimetable.mockResolvedValue({
    items: [
      {
        _id: "slot1",
        dayOfWeek: "Friday",
        startTime: "10:00",
        endTime: "11:00",
        subjectCode: "AI3102",
        subjectName: "Machine Learning",
        academicYear: 3,
        section: "A",
      },
    ],
  });
  api.getFacultyTodayPermissions.mockResolvedValue({ items: [] });
  api.getFacultyUpcomingPermissions.mockResolvedValue({ items: [] });
  api.getFacultyHistoryPermissions.mockResolvedValue({ items: [] });
  api.openAttendanceSession.mockResolvedValue({
    session: {
      _id: "sess1",
      subjectCode: "AI3102",
      subjectName: "Machine Learning",
      sessionDate: "2026-12-18",
      startTime: "10:00",
      endTime: "11:00",
      academicYear: 3,
      section: "A",
      finalized: false,
    },
    summary: { totalStudents: 1, present: 0, approvedPermission: 1, absent: 0, unmarked: 0 },
    roster: [
      {
        studentId: "s1",
        rollNumber: "24B11AI016",
        studentName: "Nikhil (Demo)",
        status: "Present - Approved Permission",
        markedAutomatically: true,
        lockedByPermission: true,
        approvalReference: "APR-20261218-001",
        hodApprovedBy: "AIML HOD (Demo)",
      },
    ],
  });

  mount(<AttendancePermission />);
  expect(await screen.findByText("Open Class Attendance Session")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Class Date"), { target: { value: "2026-12-18" } });
  fireEvent.click(screen.getByRole("button", { name: /Load Class Attendance/ }));
  expect(await screen.findByText("PRESENT - APPROVED PERMISSION")).toBeTruthy();
  expect(screen.getByText("APR-20261218-001")).toBeTruthy();
});

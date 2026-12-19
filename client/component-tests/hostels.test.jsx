import React from "react";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Hostels from "../src/pages/Hostels.jsx";
import { api } from "../src/api/client.js";

jest.mock("../src/lib/useUniverse.js", () => ({
  useUniverse: () => ({
    loading: false,
    data: {
      pois: [
        { _id: "h1", type: "hostel", name: "Boys Hostel", hostelType: "boys", block: "Hostel Block A" },
        { _id: "h2", type: "hostel", name: "Girls Hostel", hostelType: "girls", block: "Hostel Block B" },
      ],
    },
  }),
}));
const mockToast = jest.fn();
jest.mock("../src/app/providers/AuthContext.jsx", () => ({ useAuth: () => ({ user: null }) }));
jest.mock("../src/app/providers/ToastContext.jsx", () => ({ useToast: () => ({ toast: mockToast }) }));
jest.mock("../src/api/client.js", () => ({
  api: {
    getHostelOverview: jest.fn(),
    createHostelBooking: jest.fn(),
    lookupHostelBooking: jest.fn(),
    getHostelBookings: jest.fn(),
    updateHostelBookingStatus: jest.fn(),
  },
}));

const mount = (el) => render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>{el}</MemoryRouter>);

beforeEach(() => {
  api.getHostelOverview.mockResolvedValue({
    profile: {
      sourceUrl: "https://www.adityauniversity.in/admissions/hostel-fee",
      allotmentPolicy: "Rooms are allotted on a First-Come-First-Serve basis.",
      electricityNote: "Electric power charges as per individual consumption.",
      facilities: ["24×7 CCTV Surveillance"],
      feePlans: [
        { code: "NON-AC", title: "Non-AC Accommodation", annualFeeInr: 115000, sharing: "3-Sharing", roomType: "Non-AC", inclusions: ["Laundry expenses included"], notes: "" },
        { code: "AC", title: "AC Accommodation", annualFeeInr: 130000, sharing: "3-Sharing AC", roomType: "AC", inclusions: ["Medical Insurance ₹2,00,000/-"], notes: "" },
      ],
      rules: [{ category: "Attendance & Curfew", items: ["7:00 PM curfew applies."] }],
      foodTimings: [
        { meal: "Breakfast", timing: "7:30 AM – 8:30 AM", days: "Daily", note: "Egg & Bread daily" },
        { meal: "Lunch", timing: "12:00 PM – 2:00 PM", days: "Daily", note: "" },
        { meal: "Evening Snacks", timing: "4:30 PM – 5:30 PM", days: "Daily", note: "" },
        { meal: "Dinner", timing: "7:00 PM – 8:00 PM", days: "Daily", note: "" },
      ],
      dhobeyInfo: {
        days: "Monday – Saturday",
        morningTiming: "7:30 AM – 9:00 AM",
        eveningTiming: "4:00 PM – 6:00 PM",
        turnaround: "2 Days",
        rules: ["Dedicated laundry bags are provided to students.", "Ironing is provided specifically for student uniforms."],
      },
      weeklyMenu: [
        { day: "Monday", breakfast: ["Idli", "Vada"], lunch: ["Rice", "Sambar"], snacks: ["Bonda"], dinner: ["Chapathi"] },
        { day: "Sunday", breakfast: ["Masala Dosa"], lunch: ["Veg / Chicken Biryani"], snacks: ["Sweet Corn"], dinner: ["Chapathi"] },
      ],
      guestOptions: [{ roomType: "AC Guest Room", tariffNote: "Payable at Hostel Office", maxGuests: 3, amenities: ["Attached Bath"] }],
      guestContacts: [
        { label: "Campus Guest House & Parent Stay Desk", hostelType: "general", phone: "+91 99897 76661", hours: "8:00 AM – 8:00 PM", location: "Hostel Office", note: "Call to book." },
        { label: "Boys Hostel Office (Block A)", hostelType: "boys", phone: "+91 99897 76661", hours: "8:00 AM – 8:00 PM", location: "Block A", note: "Call with roll number." },
      ],
    },
    messes: [{ _id: "m1", name: "Girls Hostel Mess — Blocks A & B", area: "Girls Hostel", isOpenNow: true, items: [{ name: "Dosa" }] }],
  });
});

afterEach(() => {
  cleanup();
  jest.clearAllMocks();
});

test("Hostels module renders fee structure, rules, food timings/menu, and parent/visitor booking", async () => {
  mount(<Hostels />);
  expect(await screen.findByText("Campus Hostel Amenities & Safety")).toBeTruthy();
  const indoorMaps = within(screen.getByRole("region", { name: "Hostel indoor maps" }));
  expect(indoorMaps.getAllByRole("link", { name: "Indoor map" })).toHaveLength(8);
  expect(indoorMaps.getAllByRole("link", { name: "Indoor map" }).at(-1).getAttribute("href")).toBe("/map/indoor/hostel-h");

  // Clicking Book Parent Stay immediately displays hostel contact details to call
  const bookButtons = screen.getAllByRole("button", { name: "Book Parent Stay" });
  fireEvent.click(bookButtons[0]);
  expect(screen.getByRole("dialog", { name: "Hostel stay contact details" })).toBeTruthy();
  expect(screen.getAllByText(/\+91 99897 76661/).length).toBeGreaterThanOrEqual(1);
  fireEvent.click(screen.getByRole("button", { name: "Close" }));

  fireEvent.click(screen.getByRole("button", { name: "Fee Structure" }));
  expect(screen.getByText("Non-AC Accommodation")).toBeTruthy();
  expect(screen.getAllByText("₹1,15,000").length).toBeGreaterThanOrEqual(1);
  expect(screen.getAllByText("₹1,30,000").length).toBeGreaterThanOrEqual(1);

  fireEvent.click(screen.getByRole("button", { name: "Hostel Rules" }));
  expect(screen.getByText("7:00 PM curfew applies.")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Food Timings/ }));
  expect(screen.getByText("7:30 AM – 8:30 AM")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Sun" }));
  expect(screen.getByText("Veg / Chicken Biryani")).toBeTruthy();
  expect(screen.queryByText("Girls Hostel Mess — Blocks A & B")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: /Dhobey/ }));
  expect(screen.getByText("Monday – Saturday")).toBeTruthy();
  expect(screen.getByText(/7:30 AM – 9:00 AM/)).toBeTruthy();
  expect(screen.getByText(/4:00 PM – 6:00 PM/)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Parent \/ Visitor Booking/ }));
  expect(screen.getByText(/Book Parent \/ Visitor Accommodation/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Submit Accommodation Request" })).toBeTruthy();
});

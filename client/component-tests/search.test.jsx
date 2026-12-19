import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import GlobalSearch from "../src/components/search/GlobalSearch.jsx";

jest.mock("../src/lib/useUniverse.js", () => ({
  useUniverse: () => ({ data: { departments: [{ _id: "synthetic", name: "Synthetic Computing", block: "North Block", floor: "1st Floor", hod: "Dr. Ada" }] } }),
}));

test("global search opens, finds a campus record, and navigates to its directory", async () => {
  render(<MemoryRouter>
    <GlobalSearch />
    <Routes><Route path="/departments" element={<h1>Departments directory</h1>} /></Routes>
  </MemoryRouter>);
  fireEvent.focus(screen.getByRole("textbox", { name: "Search campus" }));
  fireEvent.change(await screen.findByRole("textbox", { name: "Search campus palette" }), { target: { value: "Synthetic" } });
  fireEvent.click(screen.getByRole("link", { name: /Synthetic Computing/ }));
  expect(await screen.findByRole("heading", { name: "Departments directory" })).toBeTruthy();
});

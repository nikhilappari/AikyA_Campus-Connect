import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import Buildings from "../src/pages/Buildings.jsx";
import { indoorBuildings, roomRoute, CORRIDOR_Y } from "../src/data/indoorBuildings.js";

const building = indoorBuildings[0];

test("selecting a storey and searching across floors shows the requested room", () => {
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Buildings /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: "Show Level 3 on building" }));
  expect(screen.getByRole("button", { name: "Bay 5" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Staff room" })).toBeTruthy();
  fireEvent.change(screen.getByRole("textbox", { name: "Search rooms and facilities" }), { target: { value: "Hall 5.2" } });
  fireEvent.click(within(screen.getByLabelText("Room search results")).getByRole("button", { name: /Hall 5.2/ }));
  expect(screen.getByRole("button", { name: "View Level 5" }).getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("button", { name: "Hall 5.2" }).getAttribute("aria-pressed")).toBe("true");
});

test("cross-floor directions honor the selected origin and retain the destination while browsing", () => {
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Buildings /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: "View Level 2" }));
  fireEvent.click(screen.getByRole("button", { name: "Hall 2.1" }));
  fireEvent.change(screen.getByLabelText("Starting floor"), { target: { value: "4" } });
  fireEvent.change(screen.getByLabelText("Start at"), { target: { value: "lift" } });
  fireEvent.click(screen.getByRole("button", { name: "Start navigation" }));
  expect(screen.getByText("Take the lift down to level 2.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "View Level 4" }));
  fireEvent.click(screen.getByRole("button", { name: "View destination floor" }));
  expect(screen.getByRole("button", { name: "Hall 2.1" }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "End route" }));
  expect(screen.queryByLabelText("Indoor directions")).toBeNull();
});

test("ground restroom routes approach through the side passage and hall routes use the corridor", () => {
  const ground = building.floors[0];
  const boys = ground.rooms.find(room => room.id === "boys");
  expect(roomRoute(ground, boys, "stairs")).toEqual([[469, 320], [469, CORRIDOR_Y], [178, CORRIDOR_Y], [178, 102], [150, 102]]);
  const second = building.floors[2];
  expect(roomRoute(second, second.rooms.find(room => room.id === "hall-2-1"), "lift")).toEqual([[539, 320], [539, CORRIDOR_Y], [775, CORRIDOR_Y], [775, 320]]);
  expect(roomRoute(second, second.rooms.find(room => room.id === "lift"), "lift")).toEqual([[539, 320]]);
});

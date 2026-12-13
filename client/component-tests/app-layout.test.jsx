import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App from "../src/app/App.jsx";

jest.mock("../src/components/layout/Sidebar.jsx", () => {
  const { Link } = require("react-router-dom");
  return {
    __esModule: true,
    default: () => <nav><Link to="/map">Explore campus</Link><Link to="/faculty">Find faculty</Link></nav>,
    BottomNav: () => null,
  };
});
jest.mock("../src/components/layout/Navbar.jsx", () => () => null);
jest.mock("../src/components/layout/EmergencyFab.jsx", () => () => null);
jest.mock("../src/components/chat/ChatWidget.jsx", () => {
  const { useState } = require("react");
  return function ChatDraft() {
    const [draft, setDraft] = useState("");
    return <input aria-label="Chat draft" value={draft} onChange={event => setDraft(event.target.value)} />;
  };
});
jest.mock("../src/pages/Dashboard.jsx", () => () => <h1>Dashboard page</h1>);
jest.mock("../src/pages/CampusMap.jsx", () => () => <h1>Map page</h1>);
jest.mock("../src/pages/Faculty.jsx", () => () => <h1>Faculty page</h1>);

test("chat draft survives navigation into and out of the map route", async () => {
  render(<MemoryRouter><App /></MemoryRouter>);
  await screen.findByRole("heading", { name: "Dashboard page" });
  fireEvent.change(screen.getByLabelText("Chat draft"), { target: { value: "Where is my classroom?" } });
  fireEvent.click(screen.getByRole("link", { name: "Explore campus" }));
  await screen.findByRole("heading", { name: "Map page" });
  expect(screen.getByLabelText("Chat draft").value).toBe("Where is my classroom?");
  fireEvent.click(screen.getByRole("link", { name: "Find faculty" }));
  await screen.findByRole("heading", { name: "Faculty page" });
  expect(screen.getByLabelText("Chat draft").value).toBe("Where is my classroom?");
  expect(screen.getAllByRole("main")).toHaveLength(1);
});

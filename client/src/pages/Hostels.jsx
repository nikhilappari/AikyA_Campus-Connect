import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  BedDouble, CalendarCheck, CheckCircle2, Clock, ExternalLink,
  MapPin, Phone, Search, Users, Navigation,
} from "lucide-react";
import { api } from "../api/client.js";
import { indoorBuildings } from "../data/indoorBuildings.js";
import { useAuth } from "../app/providers/AuthContext.jsx";
import { useToast } from "../app/providers/ToastContext.jsx";
import { useUniverse } from "../lib/useUniverse.js";
import { Chip, EmptyState, PageHeader, SkeletonGrid } from "../components/common/ui.jsx";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const ORDERED_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function todayWeekdayName() {
  const idx = new Date().getDay();
  return WEEKDAYS[idx] || "Monday";
}

function formatInr(amount) {
  return `₹${Number(amount || 0).toLocaleString("en-IN")}`;
}

function bookingTone(status) {
  const s = String(status || "").toLowerCase();
  if (["approved", "checked_in", "completed"].includes(s)) return "success";
  if (["rejected", "cancelled"].includes(s)) return "danger";
  return "warning";
}

export default function Hostels() {
  const { data, loading: universeLoading } = useUniverse(["pois"]);
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState("blocks");
  const [overview, setOverview] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState(todayWeekdayName);
  const [contactModalHostel, setContactModalHostel] = useState(null);

  // Booking state
  const [bookingForm, setBookingForm] = useState({
    visitorName: "",
    relationship: "Parent",
    phone: "",
    email: "",
    studentName: "",
    studentRollNumber: "",
    hostelPreference: "Campus Guest House",
    roomType: "Non-AC Guest Room",
    guestCount: 1,
    checkInDate: "",
    checkOutDate: "",
    purpose: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [submittedBooking, setSubmittedBooking] = useState(null);

  // Lookup state
  const [lookupRef, setLookupRef] = useState("");
  const [lookupPhone, setLookupPhone] = useState("");
  const [lookupResult, setLookupResult] = useState(null);
  const [lookupError, setLookupError] = useState("");

  // Authenticated / Admin bookings
  const [bookingsList, setBookingsList] = useState([]);
  const [roomDrafts, setRoomDrafts] = useState({});

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const res = await api.getHostelOverview();
      setOverview(res);
    } catch (err) {
      toast(err.message || "Could not load hostel details", "error");
    } finally {
      setOverviewLoading(false);
    }
  }, [toast]);

  const loadBookings = useCallback(async () => {
    if (!user) {
      setBookingsList([]);
      return;
    }
    try {
      const rows = await api.getHostelBookings();
      setBookingsList(Array.isArray(rows) ? rows : []);
    } catch {
      setBookingsList([]);
    }
  }, [user]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const hostels = (data.pois || []).filter((p) => p.type === "hostel");
  const profile = overview?.profile;

  const activeDayMenu = useMemo(() => {
    const list = profile?.weeklyMenu || [];
    return list.find((d) => d.day === selectedDay) || list[0] || null;
  }, [profile, selectedDay]);

  async function handleCreateBooking(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const created = await api.createHostelBooking({
        ...bookingForm,
        guestCount: Number(bookingForm.guestCount),
      });
      setSubmittedBooking(created);
      setLookupRef(created.referenceCode);
      setLookupPhone(created.phone);
      toast(`Accommodation request submitted (${created.referenceCode})`, "success");
      setBookingForm((prev) => ({
        ...prev,
        visitorName: "",
        phone: "",
        email: "",
        studentName: "",
        studentRollNumber: "",
        purpose: "",
      }));
      await loadBookings();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLookupBooking(e) {
    e.preventDefault();
    setLookupError("");
    setLookupResult(null);
    try {
      const res = await api.lookupHostelBooking(lookupRef.trim(), lookupPhone.trim());
      setLookupResult(res);
    } catch (err) {
      setLookupError(err.message);
    }
  }

  async function handleAdminBookingDecision(id, status) {
    const draft = roomDrafts[id] || {};
    try {
      await api.updateHostelBookingStatus(id, {
        status,
        assignedRoom: draft.assignedRoom || "",
        adminRemarks: draft.adminRemarks || "",
      });
      toast(`Booking marked as ${status}`, "success");
      await loadBookings();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  return (
    <div>
      <PageHeader
        kicker="Residence"
        title="Hostels"
        sub="Residential blocks, official fee structure, hostel rules, food timings & menu, and parent/visitor accommodation."
      />

      <div className="chips" style={{ marginBottom: 20 }}>
        <Chip active={tab === "blocks"} onClick={() => setTab("blocks")}>Hostels</Chip>
        <Chip active={tab === "fees"} onClick={() => setTab("fees")}>Fee Structure</Chip>
        <Chip active={tab === "rules"} onClick={() => setTab("rules")}>Hostel Rules</Chip>
        <Chip active={tab === "food"} onClick={() => setTab("food")}>Food Timings &amp; Menu</Chip>
        <Chip active={tab === "dhobey"} onClick={() => setTab("dhobey")}>Dhobey (Laundry)</Chip>
        <Chip active={tab === "booking"} onClick={() => setTab("booking")}>Parent / Visitor Booking</Chip>
      </div>

      {/* 1. Hostels (Original native layout + Facilities card) */}
      {tab === "blocks" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <section aria-label="Hostel indoor maps" className="grid grid-auto">
            {indoorBuildings.filter(building => building.type === "hostel").map(building => <div className="rich-card" key={building.id}>
              <div className="rc-head"><div className="rc-avatar">🏠</div><div><h3>{building.name}</h3><div className="rc-sub">Ground + {building.floors.length - 1} floors</div></div></div>
              <div className="rc-foot">
                <Link className="btn btn-primary" to={`/map/indoor/${building.id}`}>Indoor map</Link>
                <Link className="btn btn-soft" to={`/map?route=${encodeURIComponent("osm:" + building.mapPlaceIds[0])}`}><Navigation size={14} /> Directions</Link>
              </div>
            </div>)}
          </section>

          {universeLoading ? (
            <SkeletonGrid count={3} height={190} />
          ) : hostels.length === 0 ? (
            <EmptyState icon="ðŸ " title="No hostels listed" subtitle="Hostel data will appear here once added." />
          ) : (
            <div className={hostels.length === 2 ? "prj-grid-2" : "grid grid-auto"}>
              {hostels.map((h) => {
                const occupancy = h.totalRooms ? ((h.totalRooms - h.vacantRooms) / h.totalRooms) * 100 : 0;
                return (
                  <div key={h._id} className="rich-card">
                    <div className="rc-head">
                      <div className="rc-avatar">ðŸ </div>
                      <div style={{ minWidth: 0 }}>
                        <h3>{h.name}</h3>
                        <div className="rc-sub">{h.hostelType === "girls" ? "Girls hostel" : h.hostelType === "boys" ? "Boys hostel" : "Hostel"}</div>
                      </div>
                    </div>

                    <div className="rc-rows">
                      <div className="rc-row"><Users size={14} /> {h.totalRooms == null ? "Occupancy details are private" : `${h.vacantRooms} vacant of ${h.totalRooms} rooms`}</div>
                      <div className="rc-row"><MapPin size={14} /> {h.block}</div>
                      <div className="rc-row"><Phone size={14} /> {h.contact ? `${h.warden || "Warden"} · ${h.contact}` : "Warden contact is private"}</div>
                    </div>

                    {h.totalRooms != null && (
                      <div>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 6 }}>
                          <span className="muted">Occupancy</span>
                          <span className="muted">{Math.round(occupancy)}%</span>
                        </div>
                        <div style={{ height: 10, borderRadius: 99, background: "var(--surface-3)", overflow: "hidden" }}>
                          <div
                            style={{ height: "100%", borderRadius: 99, width: `${occupancy}%`, background: "linear-gradient(90deg, var(--accent), var(--cyan))" }}
                          />
                        </div>
                      </div>
                    )}

                    <div className="rc-foot" style={{ flexWrap: "wrap" }}>
                      <button type="button" className="btn btn-soft" onClick={() => navigate("/map")}>View on map</button>
                      <button type="button" className="btn btn-primary" onClick={() => setContactModalHostel(h)}>Book Parent Stay</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {profile?.facilities?.length > 0 && (
            <div className="rich-card">
              <div className="rc-head">
                <div className="rc-avatar">ðŸ›¡ï¸</div>
                <div style={{ minWidth: 0 }}>
                  <h3>Campus Hostel Amenities &amp; Safety</h3>
                  <div className="rc-sub">24Ã—7 security, medical support, and residential facilities</div>
                </div>
              </div>
              <div className="grid grid-auto" style={{ gap: 10 }}>
                {profile.facilities.map((item) => (
                  <div key={item} className="rc-row" style={{ gap: 8 }}>
                    <CheckCircle2 size={15} style={{ color: "var(--cyan)", flexShrink: 0 }} />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. Fee Structure */}
      {tab === "fees" && (
        overviewLoading ? <SkeletonGrid count={2} height={220} /> : (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div className={profile?.feePlans?.length === 2 ? "prj-grid-2" : "grid grid-auto"}>
              {(profile?.feePlans || []).map((plan) => (
                <div key={plan.code} className="rich-card">
                  <div className="rc-head" style={{ justifyContent: "space-between" }}>
                    <div>
                      <span className="badge badge-accent">{plan.roomType}</span>
                      <h3 style={{ marginTop: 8 }}>{plan.title}</h3>
                      <div className="rc-sub">{plan.sharing}</div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: 24, fontWeight: 800, color: "var(--cyan)" }}>{formatInr(plan.annualFeeInr)}</div>
                      <span className="muted" style={{ fontSize: 12 }}>per year</span>
                    </div>
                  </div>
                  <div className="rc-rows">
                    {(plan.inclusions || []).map((inc) => (
                      <div key={inc} className="rc-row">
                        <CheckCircle2 size={14} style={{ color: "var(--cyan)", flexShrink: 0 }} />
                        <span>{inc}</span>
                      </div>
                    ))}
                  </div>
                  {plan.notes && <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>{plan.notes}</p>}
                </div>
              ))}
            </div>

            <div className="rich-card">
              <div className="rc-head" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
                <div>
                  <h3>Allotment &amp; Electricity Policy</h3>
                  <p className="muted" style={{ margin: "4px 0 0", fontSize: 13 }}>
                    {profile?.electricityNote} {profile?.allotmentPolicy}
                  </p>
                </div>
                {profile?.sourceUrl && (
                  <a href={profile.sourceUrl} target="_blank" rel="noreferrer" className="btn btn-soft">
                    <ExternalLink size={14} /> Official Admissions Page
                  </a>
                )}
              </div>
            </div>
          </div>
        )
      )}

      {/* 3. Hostel Rules */}
      {tab === "rules" && (
        overviewLoading ? <SkeletonGrid count={4} height={180} /> : (
          <div className="hostel-grid-2">
            {(profile?.rules || []).map((group) => (
              <div key={group.category} className="rich-card">
                <div className="rc-head">
                  <div className="rc-avatar">ðŸ“‹</div>
                  <h3>{group.category}</h3>
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 8, fontSize: 13.5 }}>
                  {(group.items || []).map((rule) => (
                    <li key={rule}>{rule}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )
      )}

      {/* 4. Food Timings & Weekly Menu */}
      {tab === "food" && (
        overviewLoading ? <SkeletonGrid count={4} height={160} /> : (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div className="hostel-grid-4">
              {(profile?.foodTimings || []).map((slot) => (
                <div key={slot.meal} className="rich-card">
                  <div className="rc-head" style={{ justifyContent: "space-between" }}>
                    <h3>{slot.meal}</h3>
                    <span className="badge badge-accent">{slot.days || "Daily"}</span>
                  </div>
                  <div className="rc-row" style={{ color: "var(--cyan)", fontWeight: 700, fontSize: 15 }}>
                    <Clock size={15} /> {slot.timing}
                  </div>
                  {slot.note && <span className="muted" style={{ fontSize: 12.5 }}>{slot.note}</span>}
                </div>
              ))}
            </div>

            <div className="rich-card">
              <div className="rc-head" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
                <div>
                  <h3>Weekly Hostel Food Menu</h3>
                  <div className="rc-sub">Select a day to view Breakfast, Lunch, Evening Snacks, and Dinner</div>
                </div>
                <div className="chips">
                  {ORDERED_DAYS.map((day) => (
                    <Chip key={day} active={selectedDay === day} onClick={() => setSelectedDay(day)}>
                      {day.slice(0, 3)}
                    </Chip>
                  ))}
                </div>
              </div>

              {activeDayMenu ? (
                <div className="hostel-grid-2" style={{ gap: 12 }}>
                  {[
                    ["Breakfast", activeDayMenu.breakfast],
                    ["Lunch", activeDayMenu.lunch],
                    ["Evening Snacks", activeDayMenu.snacks],
                    ["Dinner", activeDayMenu.dinner],
                  ].map(([title, items]) => (
                    <div key={title} className="prj-card">
                      <strong>{title} ({activeDayMenu.day})</strong>
                      <div className="prj-inline">
                        {(items || []).map((item) => (
                          <span key={item} className="prj-badge">{item}</span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState icon="ðŸ½ï¸" title="Menu not configured" subtitle="Weekly hostel mess menu will appear here once added." />
              )}
            </div>
          </div>
        )
      )}

      {/* 4b. Dhobey (Laundry) Timings & Rules */}
      {tab === "dhobey" && (
        overviewLoading ? <SkeletonGrid count={2} height={190} /> : (
          <div className="hostel-grid-2">
            <div className="rich-card">
              <div className="rc-head" style={{ justifyContent: "space-between" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <div className="rc-avatar">ðŸ§º</div>
                  <div>
                    <h3>Dhobey Timings</h3>
                    <div className="rc-sub">{profile?.dhobeyInfo?.days || "Monday â€“ Saturday"}</div>
                  </div>
                </div>
                <span className="badge badge-accent">{profile?.dhobeyInfo?.turnaround || "2 Days"} turnaround</span>
              </div>
              <div className="rc-rows">
                <div className="rc-row">
                  <Clock size={14} style={{ color: "var(--cyan)" }} />
                  <span><strong>Morning:</strong> {profile?.dhobeyInfo?.morningTiming || "7:30 AM â€“ 9:00 AM"}</span>
                </div>
                <div className="rc-row">
                  <Clock size={14} style={{ color: "var(--cyan)" }} />
                  <span><strong>Evening:</strong> {profile?.dhobeyInfo?.eveningTiming || "4:00 PM â€“ 6:00 PM"}</span>
                </div>
                <div className="rc-row">
                  <CheckCircle2 size={14} style={{ color: "var(--cyan)" }} />
                  <span><strong>Uniform Ironing:</strong> Included for student uniforms</span>
                </div>
              </div>
            </div>

            <div className="rich-card">
              <div className="rc-head">
                <div className="rc-avatar">ðŸ“‹</div>
                <div>
                  <h3>Dhobey Rules &amp; Process</h3>
                  <div className="rc-sub">How laundry drop-off and collection works</div>
                </div>
              </div>
              <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 8, fontSize: 13.5 }}>
                {(profile?.dhobeyInfo?.rules || []).map((rule) => (
                  <li key={rule}>{rule}</li>
                ))}
              </ul>
            </div>
          </div>
        )
      )}

      {/* 5. Parent / Visitor Accommodation Booking */}
      {tab === "booking" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {profile?.guestContacts?.length > 0 && (
            <div className="rich-card">
              <div className="rc-head">
                <div className="rc-avatar">ðŸ“ž</div>
                <div>
                  <h3>Call Hostel Office to Book Parent / Visitor Stay</h3>
                  <div className="rc-sub">Parents or students can call directly to confirm room availability and book a stay.</div>
                </div>
              </div>
              <div className="prj-grid-3">
                {profile.guestContacts.map((c) => (
                  <div key={c.label} className="prj-card">
                    <strong>{c.label}</strong>
                    <a href={`tel:${String(c.phone).replace(/[^+\d]/g, "")}`} className="btn btn-primary" style={{ justifyContent: "center" }}>
                      <Phone size={15} /> {c.phone}
                    </a>
                    <div className="muted" style={{ fontSize: 12.5 }}>{c.hours}</div>
                    {c.location && <div className="muted" style={{ fontSize: 12 }}>{c.location}</div>}
                    {c.note && <div className="muted" style={{ fontSize: 12 }}>{c.note}</div>}
                  </div>
                ))}
              </div>
            </div>
          )}

          {profile?.guestOptions?.length > 0 && (
            <div className={profile.guestOptions.length === 2 ? "prj-grid-2" : "grid grid-auto"}>
              {profile.guestOptions.map((opt) => (
                <div key={opt.roomType} className="rich-card">
                  <div className="rc-head" style={{ justifyContent: "space-between" }}>
                    <div className="rc-inline" style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <BedDouble size={18} style={{ color: "var(--cyan)" }} />
                      <h3>{opt.roomType}</h3>
                    </div>
                    <span className="badge badge-accent">Max {opt.maxGuests} guests</span>
                  </div>
                  <div className="muted" style={{ fontSize: 13 }}>{opt.tariffNote}</div>
                  <div className="prj-inline">
                    {(opt.amenities || []).map((a) => <span key={a} className="prj-badge">{a}</span>)}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="prj-grid-2">
            {/* Booking Request Form */}
            <form className="rich-card" onSubmit={handleCreateBooking}>
              <h3><CalendarCheck size={16} /> Book Parent / Visitor Accommodation</h3>
              <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
                {profile?.guestPolicyNote || "Valid government photo ID is required at check-in."}
              </p>
              <div className="prj-form-grid">
                <label className="admin-field">
                  <span>Visitor / Parent Name</span>
                  <input required value={bookingForm.visitorName} onChange={(e) => setBookingForm((f) => ({ ...f, visitorName: e.target.value }))} placeholder="Full Name" />
                </label>
                <label className="admin-field">
                  <span>Relationship</span>
                  <select value={bookingForm.relationship} onChange={(e) => setBookingForm((f) => ({ ...f, relationship: e.target.value }))}>
                    <option value="Parent">Parent</option>
                    <option value="Guardian">Guardian</option>
                    <option value="Visitor">Visitor</option>
                    <option value="Alumni">Alumni</option>
                  </select>
                </label>
                <label className="admin-field">
                  <span>Contact Phone</span>
                  <input required value={bookingForm.phone} onChange={(e) => setBookingForm((f) => ({ ...f, phone: e.target.value }))} placeholder="+91 9876543210" />
                </label>
                <label className="admin-field">
                  <span>Email (optional)</span>
                  <input type="email" value={bookingForm.email} onChange={(e) => setBookingForm((f) => ({ ...f, email: e.target.value }))} placeholder="parent@example.com" />
                </label>
                <label className="admin-field">
                  <span>Student Name (optional)</span>
                  <input value={bookingForm.studentName} onChange={(e) => setBookingForm((f) => ({ ...f, studentName: e.target.value }))} placeholder="Ward's full name" />
                </label>
                <label className="admin-field">
                  <span>Student Roll Number (optional)</span>
                  <input value={bookingForm.studentRollNumber} onChange={(e) => setBookingForm((f) => ({ ...f, studentRollNumber: e.target.value }))} placeholder="24B11AI016" />
                </label>
                <label className="admin-field">
                  <span>Stay Preference</span>
                  <select value={bookingForm.hostelPreference} onChange={(e) => setBookingForm((f) => ({ ...f, hostelPreference: e.target.value }))}>
                    <option value="Campus Guest House">Campus Guest House</option>
                    <option value="Boys Hostel">Boys Hostel Visitor Wing</option>
                    <option value="Girls Hostel">Girls Hostel Visitor Wing</option>
                  </select>
                </label>
                <label className="admin-field">
                  <span>Room Type</span>
                  <select value={bookingForm.roomType} onChange={(e) => setBookingForm((f) => ({ ...f, roomType: e.target.value }))}>
                    <option value="Non-AC Guest Room">Non-AC Guest Room</option>
                    <option value="AC Guest Room">AC Guest Room</option>
                  </select>
                </label>
                <label className="admin-field">
                  <span>Check-in Date</span>
                  <input type="date" required value={bookingForm.checkInDate} onChange={(e) => setBookingForm((f) => ({ ...f, checkInDate: e.target.value }))} />
                </label>
                <label className="admin-field">
                  <span>Check-out Date</span>
                  <input type="date" required value={bookingForm.checkOutDate} onChange={(e) => setBookingForm((f) => ({ ...f, checkOutDate: e.target.value }))} />
                </label>
                <label className="admin-field">
                  <span>Number of Guests (1–3)</span>
                  <input type="number" min="1" max="3" required value={bookingForm.guestCount} onChange={(e) => setBookingForm((f) => ({ ...f, guestCount: e.target.value }))} />
                </label>
                <label className="admin-field">
                  <span>Purpose of Visit</span>
                  <input required value={bookingForm.purpose} onChange={(e) => setBookingForm((f) => ({ ...f, purpose: e.target.value }))} placeholder="Parent-faculty meeting, campus visit..." />
                </label>
              </div>
              <div>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? "Submitting Request..." : "Submit Accommodation Request"}
                </button>
              </div>

              {submittedBooking && (
                <div className="prj-card" style={{ borderColor: "var(--accent)" }}>
                  <div className="prj-panel-head">
                    <strong>Booking Submitted: {submittedBooking.referenceCode}</strong>
                    <span className={`prj-badge ${bookingTone(submittedBooking.status)}`}>{submittedBooking.status}</span>
                  </div>
                  <span className="muted" style={{ fontSize: 12.5 }}>
                    Save your reference code <strong>{submittedBooking.referenceCode}</strong> to track approval status.
                  </span>
                </div>
              )}
            </form>

            {/* Check Booking Status */}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <form className="rich-card" onSubmit={handleLookupBooking}>
                <h3><Search size={16} /> Check Booking Status</h3>
                <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>
                  Enter your reference code and contact phone number to view approval and room assignment.
                </p>
                <div className="prj-form-grid">
                  <label className="admin-field">
                    <span>Reference Code</span>
                    <input required value={lookupRef} onChange={(e) => setLookupRef(e.target.value)} placeholder="HST-2026-XXXXXX" />
                  </label>
                  <label className="admin-field">
                    <span>Contact Phone</span>
                    <input required value={lookupPhone} onChange={(e) => setLookupPhone(e.target.value)} placeholder="9876543210" />
                  </label>
                </div>
                <div>
                  <button type="submit" className="btn btn-soft">Check Status</button>
                </div>
                {lookupError && <div className="admin-error" role="alert">{lookupError}</div>}
                {lookupResult && (
                  <div className="prj-card">
                    <div className="prj-panel-head">
                      <strong>{lookupResult.referenceCode} Â· {lookupResult.visitorName}</strong>
                      <span className={`prj-badge ${bookingTone(lookupResult.status)}`}>{lookupResult.status}</span>
                    </div>
                    <div style={{ fontSize: 13 }}>
                      {lookupResult.roomType} ({lookupResult.hostelPreference}) Â· {lookupResult.checkInDate} â†’ {lookupResult.checkOutDate}
                    </div>
                    {lookupResult.assignedRoom && <div style={{ fontSize: 13 }}><strong>Assigned Room:</strong> {lookupResult.assignedRoom}</div>}
                    {lookupResult.adminRemarks && <div className="muted" style={{ fontSize: 12.5 }}>{lookupResult.adminRemarks}</div>}
                  </div>
                )}
              </form>

              {user && (
                <div className="rich-card">
                  <h3>{user.role === "admin" ? `Accommodation Requests Queue (${bookingsList.length})` : `My Submitted Requests (${bookingsList.length})`}</h3>
                  {!bookingsList.length ? (
                    <EmptyState icon="ðŸ›ï¸" title="No accommodation bookings yet" subtitle="Submitted parent and visitor stay requests will appear here." />
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      {bookingsList.map((b) => (
                        <div key={b._id} className="prj-card">
                          <div className="prj-panel-head">
                            <div>
                              <strong>{b.referenceCode}</strong> Â· {b.visitorName} ({b.relationship})
                              <div className="muted" style={{ fontSize: 12 }}>
                                {b.roomType} Â· {b.checkInDate} â†’ {b.checkOutDate} Â· {b.guestCount} guest(s)
                              </div>
                            </div>
                            <span className={`prj-badge ${bookingTone(b.status)}`}>{b.status}</span>
                          </div>
                          {b.studentRollNumber && <div className="muted" style={{ fontSize: 12 }}>Student: {b.studentName || "â€”"} ({b.studentRollNumber})</div>}
                          {b.assignedRoom && <div style={{ fontSize: 12.5 }}><strong>Assigned Room:</strong> {b.assignedRoom}</div>}
                          {user.role === "admin" && (
                            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                              <div className="prj-form-grid">
                                <input
                                  placeholder="Assign room (e.g. GH-104)"
                                  value={roomDrafts[b._id]?.assignedRoom ?? b.assignedRoom ?? ""}
                                  onChange={(e) => setRoomDrafts((d) => ({ ...d, [b._id]: { ...d[b._id], assignedRoom: e.target.value } }))}
                                  style={{ padding: "6px 8px", borderRadius: 8 }}
                                />
                                <input
                                  placeholder="Remarks..."
                                  value={roomDrafts[b._id]?.adminRemarks ?? b.adminRemarks ?? ""}
                                  onChange={(e) => setRoomDrafts((d) => ({ ...d, [b._id]: { ...d[b._id], adminRemarks: e.target.value } }))}
                                  style={{ padding: "6px 8px", borderRadius: 8 }}
                                />
                              </div>
                              <div className="prj-inline">
                                <button type="button" className="btn btn-primary" onClick={() => handleAdminBookingDecision(b._id, "approved")}>Approve</button>
                                <button type="button" className="btn btn-soft" onClick={() => handleAdminBookingDecision(b._id, "checked_in")}>Check In</button>
                                <button type="button" className="btn btn-soft" onClick={() => handleAdminBookingDecision(b._id, "rejected")}>Reject</button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Immediate Hostel Contact Modal when clicking "Book Parent Stay" */}
      {contactModalHostel && (
        <div className="prj-modal-backdrop" role="dialog" aria-modal="true" aria-label="Hostel stay contact details">
          <div className="prj-modal" style={{ maxWidth: 560 }}>
            <div className="prj-panel-head">
              <div>
                <span className="badge badge-accent">Parent / Visitor Stay</span>
                <h3 style={{ marginTop: 6 }}>{contactModalHostel.name} — Contact Details</h3>
                <p className="muted" style={{ margin: "2px 0 0", fontSize: 13 }}>
                  Call the hostel office directly to check availability and book accommodation.
                </p>
              </div>
              <button type="button" className="admin-btn" onClick={() => setContactModalHostel(null)}>Close</button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {(profile?.guestContacts || [])
                .filter((c) => c.hostelType === "general" || c.hostelType === contactModalHostel.hostelType)
                .map((c) => (
                  <div key={c.label} className="prj-card">
                    <div className="prj-panel-head">
                      <strong>{c.label}</strong>
                      <span className="prj-badge info">{c.hours}</span>
                    </div>
                    {c.location && (
                      <div className="rc-row" style={{ fontSize: 13 }}>
                        <MapPin size={14} /> {c.location}
                      </div>
                    )}
                    {c.note && <div className="muted" style={{ fontSize: 12.5 }}>{c.note}</div>}
                    <div>
                      <a
                        href={`tel:${String(c.phone).replace(/[^+\d]/g, "")}`}
                        className="btn btn-primary"
                        style={{ display: "inline-flex", alignItems: "center", gap: 8 }}
                      >
                        <Phone size={15} /> Call {c.phone}
                      </a>
                    </div>
                  </div>
                ))}
            </div>

            <div className="prj-inline" style={{ justifyContent: "space-between", paddingTop: 4 }}>
              <button
                type="button"
                className="btn btn-soft"
                onClick={() => {
                  setBookingForm((f) => ({
                    ...f,
                    hostelPreference: contactModalHostel.hostelType === "girls"
                      ? "Girls Hostel"
                      : contactModalHostel.hostelType === "boys"
                        ? "Boys Hostel"
                        : "Campus Guest House",
                  }));
                  setContactModalHostel(null);
                  setTab("booking");
                }}
              >
                Or Submit Online Request
              </button>
              <button type="button" className="btn btn-soft" onClick={() => setContactModalHostel(null)}>Done</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

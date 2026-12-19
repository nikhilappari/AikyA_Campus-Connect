import { Link, useNavigate } from "react-router-dom";
import { MapPin, Phone, Users, Navigation } from "lucide-react";
import { indoorBuildings } from "../data/indoorBuildings.js";
import { useUniverse } from "../lib/useUniverse.js";
import { PageHeader, SkeletonGrid } from "../components/common/ui.jsx";

export default function Hostels() {
  const { data, loading } = useUniverse(["pois"]);
  const navigate = useNavigate();
  const hostels = (data.pois || []).filter((p) => p.type === "hostel");

  return (
    <div>
      <PageHeader
        kicker="Residence"
        title="Hostels"
        sub="Residential blocks and campus locations. Contact and occupancy details are private."
      />

      <section aria-label="Hostel indoor maps" className="grid grid-auto" style={{ marginBottom: 24 }}>
        {indoorBuildings.filter(building => building.type === "hostel").map(building => <div className="rich-card" key={building.id}>
          <div className="rc-head"><div className="rc-avatar">🏠</div><div><h3>{building.name}</h3><div className="rc-sub">Ground + {building.floors.length - 1} floors</div></div></div>
          <div className="rc-foot">
            <Link className="btn btn-primary" to={`/map/indoor/${building.id}`}>Indoor map</Link>
            <Link className="btn btn-soft" to={`/map?route=${encodeURIComponent("osm:" + building.mapPlaceIds[0])}`}><Navigation size={14} /> Directions</Link>
          </div>
        </div>)}
      </section>

      {loading ? (
        <SkeletonGrid count={3} height={190} />
      ) : hostels.length > 0 && (
        <div className="grid grid-auto">
          {hostels.map((h) => {
            const occupancy = h.totalRooms ? ((h.totalRooms - h.vacantRooms) / h.totalRooms) * 100 : 0;
            return (
              <div key={h._id} className="rich-card">
                <div className="rc-head">
                  <div className="rc-avatar">🏠</div>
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

                {h.totalRooms != null && <div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 6 }}>
                    <span className="muted">Occupancy</span>
                    <span className="muted">{Math.round(occupancy)}%</span>
                  </div>
                  <div style={{ height: 10, borderRadius: 99, background: "var(--surface-3)", overflow: "hidden" }}>
                    <div
                      style={{ height: "100%", borderRadius: 99, width: `${occupancy}%`, background: "linear-gradient(90deg, var(--accent), var(--cyan))" }}
                    />
                  </div>
                </div>}

                <div className="rc-foot">
                  <button className="btn btn-soft" onClick={() => navigate("/map")}>View on map</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

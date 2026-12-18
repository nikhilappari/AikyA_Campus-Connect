const crypto = require("node:crypto");
const express = require("express");
const { z } = require("zod");
const { asyncRoute, HttpError } = require("../middleware/errors");
const { adminOnly, optionalAuth, requireAuth } = require("../middleware/auth");
const { parse, validateQuery } = require("../validation");
const v = require("../validation/hostels");
const { DEFAULT_HOSTEL_PROFILE } = require("../seed/hostelDefaultData");

const objectId = z.string().regex(/^[a-fA-F0-9]{24}$/, "Invalid record ID");

function digitsOnly(value) {
  return String(value || "").replace(/\D/g, "");
}

function phonesMatch(a, b) {
  const da = digitsOnly(a);
  const db = digitsOnly(b);
  if (!da || !db) return false;
  if (da === db) return true;
  return da.length >= 10 && db.length >= 10 && da.slice(-10) === db.slice(-10);
}

function generateBookingRef() {
  const year = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `HST-${year}-${suffix}`;
}

function createHostelRouter({ models, audit, limiter }) {
  const router = express.Router();
  const { HostelProfile, HostelBooking, PointOfInterest, Notification } = models;
  const pass = (req, res, next) => next();
  const bookingLimit = limiter || pass;

  router.get("/overview", validateQuery(), asyncRoute(async (req, res) => {
    const [profileDoc, messes] = await Promise.all([
      HostelProfile ? HostelProfile.findOne({ slug: "aditya-hostels" }).maxTimeMS(3000) : null,
      PointOfInterest
        ? PointOfInterest.find({ type: "shop", area: { $in: ["Boys Hostel", "Girls Hostel"] } })
            .select("name area areaGroup block openHours isOpenNow items")
            .sort({ area: 1, name: 1 })
            .maxTimeMS(3000)
        : [],
    ]);
    const profile = profileDoc
      ? (typeof profileDoc.toObject === "function" ? profileDoc.toObject() : profileDoc)
      : DEFAULT_HOSTEL_PROFILE;
    res.json({ profile, messes });
  }));

  router.put("/profile", adminOnly, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.hostelProfileUpdateBody, req.body);
    const updated = await audit(req, "HostelProfile", "update", Object.keys(body), async () => {
      const existing = await HostelProfile.findOne({ slug: "aditya-hostels" }).maxTimeMS(2000);
      if (!existing) {
        return HostelProfile.create({
          ...DEFAULT_HOSTEL_PROFILE,
          ...body,
          updatedBy: req.admin.username || req.admin.sub,
        });
      }
      existing.set({ ...body, updatedBy: req.admin.username || req.admin.sub });
      await existing.save();
      return existing;
    });
    res.json(updated);
  }));

  router.post("/bookings", bookingLimit, optionalAuth, validateQuery(), asyncRoute(async (req, res) => {
    const body = parse(v.hostelBookingCreateBody, req.body);
    const auditReq = req.admin ? req : { params: req.params, requestId: req.requestId, admin: { sub: "visitor-portal", role: "visitor" } };
    const created = await audit(auditReq, "HostelBooking", "create", Object.keys(body), async () => {
      let referenceCode = generateBookingRef();
      for (let i = 0; i < 4; i += 1) {
        const dup = await HostelBooking.findOne({ referenceCode }).maxTimeMS(1500);
        if (!dup) break;
        referenceCode = generateBookingRef();
      }
      const doc = await HostelBooking.create({
        ...body,
        referenceCode,
        status: "pending",
        requestedById: req.admin ? String(req.admin.sub) : "",
        requestedByRole: req.admin ? req.admin.role : "visitor",
      });

      if (Notification) {
        try {
          await Notification.create({
            title: `Hostel guest booking request: ${doc.referenceCode}`,
            body: `${doc.visitorName} (${doc.relationship}) requested ${doc.roomType} from ${doc.checkInDate} to ${doc.checkOutDate}.`,
            type: "notice",
            audience: "role",
            targetRoles: ["admin"],
            status: "sent",
            publishedAt: new Date(),
            createdBy: req.admin ? String(req.admin.sub) : "visitor-portal",
          });
        } catch {
          // Non-critical notification failure should not block booking creation.
        }
      }
      return doc;
    });
    res.status(201).json(created);
  }));

  router.get("/bookings/lookup", validateQuery(v.hostelBookingLookupQuery), asyncRoute(async (req, res) => {
    const { referenceCode, phone } = req.validQuery;
    const booking = await HostelBooking.findOne({ referenceCode: referenceCode.toUpperCase() }).maxTimeMS(2000);
    if (!booking || !phonesMatch(booking.phone, phone)) {
      throw new HttpError(404, "No booking matched that reference code and phone number");
    }
    res.json({
      _id: booking._id,
      referenceCode: booking.referenceCode,
      visitorName: booking.visitorName,
      relationship: booking.relationship,
      hostelPreference: booking.hostelPreference,
      roomType: booking.roomType,
      guestCount: booking.guestCount,
      checkInDate: booking.checkInDate,
      checkOutDate: booking.checkOutDate,
      status: booking.status,
      assignedRoom: booking.assignedRoom || "",
      adminRemarks: booking.adminRemarks || "",
      createdAt: booking.createdAt,
    });
  }));

  router.get("/bookings", requireAuth, validateQuery(v.hostelBookingListQuery), asyncRoute(async (req, res) => {
    const status = req.validQuery?.status || "";
    const filter = req.admin.role === "admin"
      ? (status ? { status } : {})
      : { requestedById: String(req.admin.sub), ...(status ? { status } : {}) };
    const rows = await HostelBooking.find(filter).sort({ createdAt: -1 }).maxTimeMS(3000);
    res.json(rows);
  }));

  router.put("/bookings/:id", adminOnly, validateQuery(), asyncRoute(async (req, res) => {
    const bookingId = objectId.parse(req.params.id);
    const body = parse(v.hostelBookingUpdateBody, req.body);

    const updated = await audit(req, "HostelBooking", "update", Object.keys(body), async () => {
      const booking = await HostelBooking.findById(bookingId).maxTimeMS(2000);
      if (!booking) throw new HttpError(404, "Hostel booking not found");
      booking.status = body.status;
      booking.assignedRoom = body.assignedRoom ?? booking.assignedRoom;
      booking.adminRemarks = body.adminRemarks ?? booking.adminRemarks;
      booking.reviewedBy = req.admin.username || req.admin.sub;
      booking.reviewedAt = new Date();
      await booking.save();

      if (Notification && booking.requestedById && ["student", "faculty", "coordinator"].includes(booking.requestedByRole)) {
        try {
          await Notification.create({
            title: `Hostel booking ${booking.status}: ${booking.referenceCode}`,
            body: booking.assignedRoom
              ? `Assigned room: ${booking.assignedRoom}. ${booking.adminRemarks || ""}`.trim()
              : (booking.adminRemarks || `Your guest accommodation request is now ${booking.status}.`),
            type: "notice",
            audience: "recipient",
            recipient: `${booking.requestedByRole}:${String(booking.requestedById).toLowerCase()}`,
            status: "sent",
            publishedAt: new Date(),
            createdBy: req.admin.username || req.admin.sub,
          });
        } catch {
          // Non-critical notification failure should not revert booking decision.
        }
      }
      return booking;
    });

    res.json(updated);
  }));

  return router;
}

module.exports = createHostelRouter;

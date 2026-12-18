const express = require("express");
const { requireAuth } = require("../middleware/auth");
const { asyncRoute, HttpError } = require("../middleware/errors");
const { parse, validateId } = require("../validation");
const {
  openSessionSchema,
  markAttendanceSchema,
  retrospectiveVerifySchema,
} = require("../validation/attendance");
const { createPermissionService } = require("../services/attendance/permissionService");

function createAttendanceRouter({ models, audit }) {
  const router = express.Router();
  const service = createPermissionService(models);
  const { AttendanceSession, Hod } = models;

  router.get("/sessions", requireAuth, asyncRoute(async (req, res) => {
    const { role, sub } = req.admin;
    const filter = {};
    if (role === "faculty") {
      filter.facultyId = sub;
    } else if (role === "hod") {
      const hod = await Hod.findById(sub).maxTimeMS(2000);
      if (!hod || hod.status !== "active") throw new HttpError(403, "Active HOD account not found");
      filter.departmentId = hod.departmentId;
    } else if (role !== "admin") {
      throw new HttpError(403, "Access denied");
    }
    if (req.query.date && typeof req.query.date === "string") {
      filter.sessionDate = req.query.date;
    }
    const sessions = await AttendanceSession.find(filter)
      .sort({ sessionDate: -1, startTime: 1 })
      .limit(200)
      .maxTimeMS(3000);
    res.json({ items: sessions });
  }));

  router.post("/sessions/open", requireAuth, asyncRoute(async (req, res) => {
    const payload = parse(openSessionSchema, req.body);
    const details = await service.openOrCreateSession(req.admin, payload);
    res.json(details);
  }));

  router.get("/sessions/:id", requireAuth, validateId, asyncRoute(async (req, res) => {
    const details = await service.getSessionDetails(req.admin, req.params.id);
    res.json(details);
  }));

  router.post("/sessions/:id/records", requireAuth, validateId, asyncRoute(async (req, res) => {
    const { records } = parse(markAttendanceSchema, req.body);
    const details = audit
      ? await audit(req, "AttendanceRecord", "update", ["records"], () => service.saveSessionRecords(req.admin, req.params.id, records))
      : await service.saveSessionRecords(req.admin, req.params.id, records);
    res.json(details);
  }));

  router.post("/sessions/:id/finalize", requireAuth, validateId, asyncRoute(async (req, res) => {
    const details = await service.finalizeSession(req.admin, req.params.id);
    res.json(details);
  }));

  router.post("/sessions/:id/retrospective-verify", requireAuth, validateId, asyncRoute(async (req, res) => {
    const payload = parse(retrospectiveVerifySchema, req.body);
    const details = await service.verifyRetrospectivePermission(req.admin, req.params.id, payload);
    res.json(details);
  }));

  return router;
}

module.exports = createAttendanceRouter;

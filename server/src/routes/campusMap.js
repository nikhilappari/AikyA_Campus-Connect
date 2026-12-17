const express = require("express");

module.exports = function createCampusMapRouter(service) {
  const router = express.Router();
  router.get("/layout", async (req, res, next) => {
    try {
      const result = await service.getLayout();
      if (!result.layout) {
        res.set("Retry-After", String(Math.max(1, Math.ceil(result.refreshAfterMs / 1000))));
        return res.status(503).json({ error: "Live map updates are unavailable. The saved campus layout is still available.", status: "unavailable" });
      }
      res.json(result);
    } catch (error) { next(error); }
  });
  return router;
};

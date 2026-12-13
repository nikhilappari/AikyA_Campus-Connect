require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("./config/db");
const { validateProductionConfig } = require("./config/security");
const { createApp } = require("./app");

const app = createApp();
async function start() {
  validateProductionConfig();
  mongoose.set("bufferCommands", false);
  await connectDB();
  if (app.locals.busTracking.enabled()) {
    const topology = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!topology.setName && topology.msg !== "isdbgrid") throw new Error("Bus tracking requires a replica set or sharded MongoDB with transactions");
    await app.locals.busTracking.ready();
  }
  const server = app.listen(process.env.PORT || 5000, () => console.log("AIKYA API is listening"));
  server.on("error", () => { console.error("API listener failed"); process.exitCode = 1; mongoose.disconnect(); });
  for (const signal of ["SIGTERM", "SIGINT"]) process.once(signal, () => {
    const deadline = setTimeout(() => process.exit(1), 10000).unref();
    server.close(async () => { await mongoose.disconnect(); clearTimeout(deadline); });
  });
  return server;
}
if (require.main === module) start().catch(async () => { console.error(!process.env.MONGODB_URI?.trim() ? "API startup failed: configure MONGODB_URI in server/.env, then restart the backend." : "API startup failed; check server configuration and database access"); await mongoose.disconnect(); process.exitCode = 1; });
module.exports = app;
module.exports.createApp = createApp;
module.exports.start = start;

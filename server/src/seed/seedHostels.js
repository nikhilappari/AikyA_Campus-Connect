require("dotenv").config();
const mongoose = require("mongoose");
const connectDB = require("../config/db");
const { assertSeedSafety } = require("./safety");
const HostelProfile = require("../models/HostelProfile");
const { DEFAULT_HOSTEL_PROFILE } = require("./hostelDefaultData");

async function seedHostels() {
  const { reset } = assertSeedSafety();
  await connectDB({ directConnection: true });

  if (reset) {
    await HostelProfile.updateOne(
      { slug: DEFAULT_HOSTEL_PROFILE.slug },
      { $set: DEFAULT_HOSTEL_PROFILE },
      { upsert: true, runValidators: true }
    );
  } else {
    await HostelProfile.updateOne(
      { slug: DEFAULT_HOSTEL_PROFILE.slug },
      { $setOnInsert: DEFAULT_HOSTEL_PROFILE },
      { upsert: true, runValidators: true }
    );
  }

  console.log("Local hostel profile seed completed (fee structure, rules, food timings, weekly menu, and guest options).");
  await mongoose.disconnect();
}

if (require.main === module) {
  seedHostels().catch(async (err) => {
    console.error("Hostel seed refused or failed:", err?.message || "unknown error");
    await mongoose.disconnect();
    process.exitCode = 1;
  });
}

module.exports = { seedHostels };

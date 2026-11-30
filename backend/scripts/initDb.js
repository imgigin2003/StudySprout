// Creates (or updates) the Postgres tables. Safe to run repeatedly.
//   DATABASE_URL=postgres://... npm run db:init
require("dotenv").config();
const { ensureSchema, closeDB } = require("../config/db");

ensureSchema()
  .then(() => {
    console.log("✅ Database schema is ready");
  })
  .catch((error) => {
    console.error("❌ Failed to apply schema:", error.message);
    process.exitCode = 1;
  })
  .finally(() => closeDB());

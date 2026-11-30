const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// True when `value` looks like a Postgres UUID (all record ids are UUIDs).
const isUuid = (value) => typeof value === "string" && UUID_RE.test(value);

// Coerce request input to an integer, falling back to `fallback`.
const toInt = (value, fallback = 0) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : fallback;
};

module.exports = { isUuid, toInt };

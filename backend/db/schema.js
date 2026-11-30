// StudySprout Postgres schema.
//
// Kept as a JS module (not a .sql file) so Vercel always bundles it with the
// serverless function. Applied by config/db.js on startup and by
// `npm run db:init`.

module.exports = `
-- Every statement is idempotent (IF NOT EXISTS), so this can safely run on
-- every cold start. gen_random_uuid() is built into Postgres 13+.

CREATE TABLE IF NOT EXISTS users (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                   TEXT NOT NULL,
  email                  TEXT NOT NULL UNIQUE,
  password               TEXT NOT NULL,
  lvl_of_education       TEXT,
  major                  TEXT,
  garden_name            TEXT NOT NULL DEFAULT 'My Garden',
  reset_password_token   TEXT,
  reset_password_expires TIMESTAMPTZ,
  streak_days            INTEGER NOT NULL DEFAULT 0,
  total_xp               INTEGER NOT NULL DEFAULT 0,
  created_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS users_reset_password_token_idx
  ON users (reset_password_token)
  WHERE reset_password_token IS NOT NULL;

CREATE TABLE IF NOT EXISTS plants (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  plant_type      TEXT NOT NULL DEFAULT 'Sunflower',
  growth_duration INTEGER NOT NULL DEFAULT 0,
  xp_value        INTEGER NOT NULL DEFAULT 0,
  image           TEXT NOT NULL DEFAULT '',
  description     TEXT NOT NULL DEFAULT '',
  is_master       BOOLEAN NOT NULL DEFAULT false,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One row per occupied plot in a user's garden (was the embedded
-- User.garden array in MongoDB). The row id is the plotId the API uses.
CREATE TABLE IF NOT EXISTS garden_plots (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  plant_id     UUID REFERENCES plants (id) ON DELETE SET NULL,
  planted_at   TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  row_index    INTEGER NOT NULL DEFAULT 0,
  plot_index   INTEGER NOT NULL DEFAULT 0,
  plant_status TEXT NOT NULL DEFAULT 'growing'
    CHECK (plant_status IN ('growing', 'ready to harvest', 'harvested')),
  current_xp   INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS garden_plots_user_id_idx ON garden_plots (user_id);

-- Was User.harvestedPlants (array of Plant refs).
CREATE TABLE IF NOT EXISTS harvested_plants (
  user_id      UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  plant_id     UUID NOT NULL REFERENCES plants (id) ON DELETE CASCADE,
  harvested_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (user_id, plant_id)
);

-- Was User.windowDisplay (array of Plant refs).
CREATE TABLE IF NOT EXISTS window_display (
  user_id  UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  plant_id UUID NOT NULL REFERENCES plants (id) ON DELETE CASCADE,
  added_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (user_id, plant_id)
);

CREATE TABLE IF NOT EXISTS pomodoro_sessions (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  -- Not a foreign key: a plot can be harvested/removed while its past
  -- sessions are kept (same as the MongoDB version).
  plot_id           UUID NOT NULL,
  time_duration     INTEGER NOT NULL
    CHECK (time_duration IN (5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60)),
  session_completed INTEGER NOT NULL DEFAULT 0,
  status            TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'completed', 'paused', 'canceled')),
  start_time        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pomodoro_sessions_user_id_idx ON pomodoro_sessions (user_id);
`;

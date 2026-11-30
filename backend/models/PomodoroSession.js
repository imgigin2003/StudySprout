const { query } = require("../config/db");

const ALLOWED_DURATIONS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60];

const SESSION_COLUMNS =
  "id, user_id, plot_id, time_duration, session_completed, status, start_time";

// Same shape as the old Mongoose document.
const toSession = (row) =>
  row && {
    _id: row.id,
    user: row.user_id,
    plotId: row.plot_id,
    timeDuration: row.time_duration,
    sessionCompleted: row.session_completed,
    status: row.status,
    startTime: row.start_time,
  };

const create = async ({ userId, plotId, timeDuration }) => {
  const { rows } = await query(
    `INSERT INTO pomodoro_sessions (user_id, plot_id, time_duration)
     VALUES ($1, $2, $3) RETURNING ${SESSION_COLUMNS}`,
    [userId, plotId, timeDuration],
  );
  return toSession(rows[0]);
};

const findByIdForUser = async (id, userId, db = { query }) => {
  const { rows } = await db.query(
    `SELECT ${SESSION_COLUMNS} FROM pomodoro_sessions
      WHERE id = $1 AND user_id = $2`,
    [id, userId],
  );
  return toSession(rows[0]) || null;
};

const update = async (id, { status, sessionCompleted }, db = { query }) => {
  const { rows } = await db.query(
    `UPDATE pomodoro_sessions
        SET status = $2, session_completed = $3
      WHERE id = $1 RETURNING ${SESSION_COLUMNS}`,
    [id, status, sessionCompleted],
  );
  return toSession(rows[0]);
};

module.exports = {
  ALLOWED_DURATIONS,
  create,
  findByIdForUser,
  update,
};

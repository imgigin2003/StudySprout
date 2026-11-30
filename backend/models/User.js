const bcrypt = require("bcryptjs");
const { query } = require("../config/db");

const PUBLIC_COLUMNS =
  "id, name, email, lvl_of_education, major, garden_name, streak_days, total_xp";

const hashPassword = async (password) => {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
};

// Shape a DB row like the old Mongoose document (minus the password) so the
// frontend keeps working unchanged.
const toUser = (row) =>
  row && {
    _id: row.id,
    name: row.name,
    email: row.email,
    lvlOfEducation: row.lvl_of_education ?? undefined,
    major: row.major ?? undefined,
    gardenName: row.garden_name,
    streakDays: row.streak_days,
    totalXP: row.total_xp,
  };

// Includes the password hash — only for credential checks, never send it out.
const findByEmailWithPassword = async (email) => {
  const { rows } = await query(
    `SELECT ${PUBLIC_COLUMNS}, password FROM users WHERE email = $1`,
    [email],
  );
  return rows[0] || null;
};

const findById = async (id, db = { query }) => {
  const { rows } = await db.query(
    `SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = $1`,
    [id],
  );
  return toUser(rows[0]) || null;
};

const create = async ({ name, email, password, gardenName }) => {
  const hashed = await hashPassword(password);
  const { rows } = await query(
    `INSERT INTO users (name, email, password, garden_name)
     VALUES ($1, $2, $3, COALESCE($4, 'My Garden'))
     RETURNING ${PUBLIC_COLUMNS}`,
    [name, email, hashed, gardenName || null],
  );
  return toUser(rows[0]);
};

const setResetToken = async (id, token, expiresAt) => {
  await query(
    `UPDATE users
        SET reset_password_token = $2, reset_password_expires = $3
      WHERE id = $1`,
    [id, token, expiresAt],
  );
};

const findByValidResetToken = async (token) => {
  const { rows } = await query(
    `SELECT ${PUBLIC_COLUMNS} FROM users
      WHERE reset_password_token = $1 AND reset_password_expires > now()`,
    [token],
  );
  return toUser(rows[0]) || null;
};

const resetPassword = async (id, newPassword) => {
  const hashed = await hashPassword(newPassword);
  await query(
    `UPDATE users
        SET password = $2, reset_password_token = NULL, reset_password_expires = NULL
      WHERE id = $1`,
    [id, hashed],
  );
};

// Adds XP and returns the new total.
const addTotalXP = async (id, delta, db = { query }) => {
  const { rows } = await db.query(
    "UPDATE users SET total_xp = total_xp + $2 WHERE id = $1 RETURNING total_xp",
    [id, delta],
  );
  return rows[0]?.total_xp;
};

// Full profile in the same shape the Mongoose version returned: garden plots
// with plant ids, plus harvested / window-display plant id lists.
const getProfile = async (id) => {
  const user = await findById(id);
  if (!user) return null;

  const [garden, harvested, display] = await Promise.all([
    query(
      `SELECT id, plant_id, planted_at, row_index, plot_index, plant_status, current_xp
         FROM garden_plots WHERE user_id = $1 ORDER BY planted_at, id`,
      [id],
    ),
    query(
      `SELECT plant_id FROM harvested_plants
        WHERE user_id = $1 ORDER BY harvested_at, plant_id`,
      [id],
    ),
    query(
      `SELECT plant_id FROM window_display
        WHERE user_id = $1 ORDER BY added_at, plant_id`,
      [id],
    ),
  ]);

  return {
    ...user,
    garden: garden.rows.map((r) => ({
      _id: r.id,
      plant: r.plant_id,
      plantedAt: r.planted_at,
      row_index: r.row_index,
      plot_index: r.plot_index,
      plantStatus: r.plant_status,
      currentXP: r.current_xp,
    })),
    harvestedPlants: harvested.rows.map((r) => r.plant_id),
    windowDisplay: display.rows.map((r) => r.plant_id),
  };
};

module.exports = {
  toUser,
  findByEmailWithPassword,
  findById,
  create,
  setResetToken,
  findByValidResetToken,
  resetPassword,
  addTotalXP,
  getProfile,
};

const { query } = require("../config/db");

const PLANT_COLUMNS =
  "id, name, plant_type, growth_duration, xp_value, image, description, is_master";

// Shape a DB row like the old Mongoose document so the frontend is unchanged.
const toPlant = (row) =>
  row && {
    _id: row.id,
    name: row.name,
    plantType: row.plant_type,
    growthDuration: row.growth_duration,
    xpValue: row.xp_value,
    image: row.image,
    description: row.description,
    isMaster: row.is_master,
  };

const create = async (
  { name, plantType, growthDuration, xpValue, image, description, isMaster },
  db = { query },
) => {
  const { rows } = await db.query(
    `INSERT INTO plants
       (name, plant_type, growth_duration, xp_value, image, description, is_master)
     VALUES ($1, COALESCE($2, 'Sunflower'), COALESCE($3, 0), COALESCE($4, 0),
             COALESCE($5, ''), COALESCE($6, ''), COALESCE($7, false))
     RETURNING ${PLANT_COLUMNS}`,
    [
      name,
      plantType ?? null,
      growthDuration ?? null,
      xpValue ?? null,
      image ?? null,
      description ?? null,
      isMaster ?? null,
    ],
  );
  return toPlant(rows[0]);
};

const findAll = async () => {
  const { rows } = await query(
    `SELECT ${PLANT_COLUMNS} FROM plants ORDER BY created_at, id`,
  );
  return rows.map(toPlant);
};

const findById = async (id, db = { query }) => {
  const { rows } = await db.query(
    `SELECT ${PLANT_COLUMNS} FROM plants WHERE id = $1`,
    [id],
  );
  return toPlant(rows[0]) || null;
};

const setMaster = async (id, isMaster, db = { query }) => {
  await db.query("UPDATE plants SET is_master = $2 WHERE id = $1", [
    id,
    isMaster,
  ]);
};

const deleteById = async (id, db = { query }) => {
  await db.query("DELETE FROM plants WHERE id = $1", [id]);
};

module.exports = {
  PLANT_COLUMNS,
  toPlant,
  create,
  findAll,
  findById,
  setMaster,
  deleteById,
};

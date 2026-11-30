const { query } = require("../config/db");
const { toPlant } = require("./Plant");

// Garden plots, harvested plants and the window display — these were arrays
// embedded in the MongoDB User document and are now their own tables.

const PLOT_SELECT = `
  SELECT gp.id, gp.planted_at, gp.row_index, gp.plot_index, gp.plant_status,
         gp.current_xp, gp.plant_id,
         p.id AS p_id, p.name AS p_name, p.plant_type AS p_plant_type,
         p.growth_duration AS p_growth_duration, p.xp_value AS p_xp_value,
         p.image AS p_image, p.description AS p_description,
         p.is_master AS p_is_master
    FROM garden_plots gp
    LEFT JOIN plants p ON p.id = gp.plant_id`;

// Same shape as a populated `user.garden[i]` from Mongoose.
const toPlot = (row) =>
  row && {
    _id: row.id,
    plant: row.p_id
      ? toPlant({
          id: row.p_id,
          name: row.p_name,
          plant_type: row.p_plant_type,
          growth_duration: row.p_growth_duration,
          xp_value: row.p_xp_value,
          image: row.p_image,
          description: row.p_description,
          is_master: row.p_is_master,
        })
      : null,
    plantedAt: row.planted_at,
    row_index: row.row_index,
    plot_index: row.plot_index,
    plantStatus: row.plant_status,
    currentXP: row.current_xp,
  };

const listPlots = async (userId, db = { query }) => {
  const { rows } = await db.query(
    `${PLOT_SELECT} WHERE gp.user_id = $1 ORDER BY gp.planted_at, gp.id`,
    [userId],
  );
  return rows.map(toPlot);
};

// Pass `forUpdate: true` inside a transaction to lock the plot row.
const getPlot = async (userId, plotId, db = { query }, { forUpdate } = {}) => {
  const { rows } = await db.query(
    `${PLOT_SELECT} WHERE gp.user_id = $1 AND gp.id = $2${
      forUpdate ? " FOR UPDATE OF gp" : ""
    }`,
    [userId, plotId],
  );
  return toPlot(rows[0]) || null;
};

const addPlot = async (
  userId,
  { plantId, rowIndex, plotIndex },
  db = { query },
) => {
  const { rows } = await db.query(
    `INSERT INTO garden_plots (user_id, plant_id, row_index, plot_index)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [userId, plantId, rowIndex, plotIndex],
  );
  return rows[0].id;
};

const updatePlot = async (plotId, { currentXP, plantStatus }, db = { query }) => {
  await db.query(
    "UPDATE garden_plots SET current_xp = $2, plant_status = $3 WHERE id = $1",
    [plotId, currentXP, plantStatus],
  );
};

// Returns the removed plot's plant_id, or null if the plot wasn't found.
const deletePlot = async (userId, plotId, db = { query }) => {
  const { rows } = await db.query(
    "DELETE FROM garden_plots WHERE user_id = $1 AND id = $2 RETURNING plant_id",
    [userId, plotId],
  );
  return rows.length ? { plantId: rows[0].plant_id } : null;
};

// --- Harvested plants (the "shelf") ---

const addHarvested = async (userId, plantId, db = { query }) => {
  await db.query(
    `INSERT INTO harvested_plants (user_id, plant_id) VALUES ($1, $2)
     ON CONFLICT DO NOTHING`,
    [userId, plantId],
  );
};

const harvestedIds = async (userId, db = { query }) => {
  const { rows } = await db.query(
    `SELECT plant_id FROM harvested_plants
      WHERE user_id = $1 ORDER BY harvested_at, plant_id`,
    [userId],
  );
  return rows.map((r) => r.plant_id);
};

const listHarvested = async (userId) => {
  const { rows } = await query(
    `SELECT p.* FROM harvested_plants h
       JOIN plants p ON p.id = h.plant_id
      WHERE h.user_id = $1 ORDER BY h.harvested_at, h.plant_id`,
    [userId],
  );
  return rows.map(toPlant);
};

const isHarvested = async (userId, plantId, db = { query }) => {
  const { rowCount } = await db.query(
    "SELECT 1 FROM harvested_plants WHERE user_id = $1 AND plant_id = $2",
    [userId, plantId],
  );
  return rowCount > 0;
};

const removeHarvested = async (userId, plantId, db = { query }) => {
  const { rowCount } = await db.query(
    "DELETE FROM harvested_plants WHERE user_id = $1 AND plant_id = $2",
    [userId, plantId],
  );
  return rowCount > 0;
};

// --- Window display ---

const isDisplayed = async (userId, plantId) => {
  const { rowCount } = await query(
    "SELECT 1 FROM window_display WHERE user_id = $1 AND plant_id = $2",
    [userId, plantId],
  );
  return rowCount > 0;
};

const addToDisplay = async (userId, plantId) => {
  await query(
    `INSERT INTO window_display (user_id, plant_id) VALUES ($1, $2)
     ON CONFLICT DO NOTHING`,
    [userId, plantId],
  );
};

const listDisplay = async (userId) => {
  const { rows } = await query(
    `SELECT p.* FROM window_display w
       JOIN plants p ON p.id = w.plant_id
      WHERE w.user_id = $1 ORDER BY w.added_at, w.plant_id`,
    [userId],
  );
  return rows.map(toPlant);
};

module.exports = {
  listPlots,
  getPlot,
  addPlot,
  updatePlot,
  deletePlot,
  addHarvested,
  harvestedIds,
  listHarvested,
  isHarvested,
  removeHarvested,
  isDisplayed,
  addToDisplay,
  listDisplay,
};

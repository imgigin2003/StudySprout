const Plant = require("../models/Plant");
const Garden = require("../models/Garden");
const { withTransaction } = require("../config/db");
const { isUuid, toInt } = require("../utils/validate");

const createPlant = async (req, res, next) => {
  const { name, plantType, xpValue, growthDuration, image, description } =
    req.body;

  try {
    if (!name) {
      return res.status(400).json({ message: "Plant name is required." });
    }
    const newPlant = await Plant.create({
      name,
      plantType,
      xpValue: xpValue === undefined ? undefined : toInt(xpValue, 0),
      growthDuration:
        growthDuration === undefined ? undefined : toInt(growthDuration, 0),
      image,
      description,
    });
    res
      .status(201)
      .json({ message: "Plant created successfully", plant: newPlant });
  } catch (error) {
    next(error);
  }
};

const getAllPlants = async (req, res, next) => {
  try {
    const plants = await Plant.findAll();
    res.status(200).json({ plants });
  } catch (error) {
    console.error("Error Fetching Plants: ", error);
    next(error);
  }
};

const getPlantById = async (req, res, next) => {
  try {
    const plantId = req.params.id;
    const getPlant = isUuid(plantId) ? await Plant.findById(plantId) : null;
    if (!getPlant) {
      return res.status(404).json({ message: "Plant not found" });
    }
    res.status(200).json({ plant: getPlant });
  } catch (error) {
    next(error);
  }
};

const getHarvestedPlants = async (req, res, next) => {
  try {
    const harvestedPlants = await Garden.listHarvested(req.user._id);
    res.status(200).json({
      harvestedPlants,
      stats: {
        streakDays: req.user.streakDays,
        totalXP: req.user.totalXP,
      },
    });
  } catch (error) {
    next(error);
  }
};

const deleteHarvestedPlant = async (req, res, next) => {
  try {
    const { plantId } = req.body;
    if (!plantId)
      return res.status(400).json({ message: "Plant ID is required." });

    const removed = isUuid(plantId)
      ? await withTransaction(async (client) => {
          const ok = await Garden.removeHarvested(req.user._id, plantId, client);
          // Deleting the plant also removes it from the window display.
          if (ok) await Plant.deleteById(plantId, client);
          return ok;
        })
      : false;
    if (!removed)
      return res
        .status(404)
        .json({ message: "Plant not found in harvested list." });

    res.status(200).json({ message: "Plant removed from shelf." });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createPlant,
  getAllPlants,
  getPlantById,
  getHarvestedPlants,
  deleteHarvestedPlant,
};

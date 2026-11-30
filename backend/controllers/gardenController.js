const Garden = require("../models/Garden");
const Plant = require("../models/Plant");
const User = require("../models/User");
const { withTransaction } = require("../config/db");
const { isUuid, toInt } = require("../utils/validate");

const plantSeed = async (req, res, next) => {
  try {
    const user = req.user;
    const {
      name,
      plant_type,
      growthDuration,
      xpValue,
      description,
      isMaster,
      row_index,
      plot_index,
    } = req.body;

    if (!name) {
      return res.status(400).json({ message: "Plant name is required." });
    }

    const plantType = plant_type || "rose";

    const starterPlants = ["cactus", "rose"];
    if (user.streakDays < 7 && !starterPlants.includes(plantType)) {
      return res.status(403).json({
        message: "You need a 7-days Streak to unlock this plant type.",
      });
    }

    await withTransaction(async (client) => {
      const newPlant = await Plant.create(
        {
          name,
          plantType,
          growthDuration: toInt(growthDuration, 0) || 30,
          xpValue: toInt(xpValue, 0) || 100,
          description: description || "",
          isMaster: Boolean(isMaster),
        },
        client,
      );
      await Garden.addPlot(
        user._id,
        {
          plantId: newPlant._id,
          rowIndex: toInt(row_index, 0),
          plotIndex: toInt(plot_index, 0),
        },
        client,
      );
    });

    const garden = await Garden.listPlots(user._id);

    res.status(201).json({
      message: "Planted the Seed successfully!",
      garden,
    });
  } catch (error) {
    console.error("plantSeed error:", error);
    next(error);
  }
};

const getGarden = async (req, res, next) => {
  try {
    const garden = await Garden.listPlots(req.user._id);
    res.status(200).json({ garden });
  } catch (error) {
    next(error);
  }
};

const harvestPlant = async (req, res, next) => {
  try {
    const { plotId, isEarlyMastery } = req.body;
    if (!plotId) return res.status(400).json({ message: "Invalid Plot id." });

    const userId = req.user._id;
    const result = await withTransaction(async (client) => {
      const plot = isUuid(plotId)
        ? await Garden.getPlot(userId, plotId, client, { forUpdate: true })
        : null;
      if (!plot || !plot.plant) {
        return {
          status: 404,
          body: { message: "Plot not found in the garden" },
        };
      }

      const alreadyReady = plot.plantStatus === "ready to harvest";

      if (!alreadyReady && !isEarlyMastery) {
        const plantedTime = new Date(plot.plantedAt).getTime();
        const growthTime = plot.plant.growthDuration * 60 * 1000;
        if (Date.now() < plantedTime + growthTime) {
          return {
            status: 400,
            body: { message: "The Plant hasn't bloomed yet!" },
          };
        }
      }

      if (isEarlyMastery) {
        await Plant.setMaster(plot.plant._id, true, client);
      }

      const totalXP = await User.addTotalXP(
        userId,
        plot.plant.xpValue,
        client,
      );
      await Garden.addHarvested(userId, plot.plant._id, client);
      await Garden.deletePlot(userId, plotId, client);
      const harvestedPlants = await Garden.harvestedIds(userId, client);

      return {
        status: 200,
        body: {
          message: "Plant harvested successfully.",
          totalXP,
          harvestedPlants,
        },
      };
    });

    res.status(result.status).json(result.body);
  } catch (error) {
    next(error);
  }
};

const removePlant = async (req, res, next) => {
  try {
    const { plotId } = req.body;
    if (!plotId) return res.status(400).json({ message: "Invalid Plot ID." });

    const removed = isUuid(plotId)
      ? await withTransaction(async (client) => {
          const plot = await Garden.deletePlot(req.user._id, plotId, client);
          // The plant row was created for this plot only, so drop it too.
          if (plot && plot.plantId) {
            await Plant.deleteById(plot.plantId, client);
          }
          return plot;
        })
      : null;
    if (!removed) return res.status(404).json({ message: "Plot not found." });

    res.status(200).json({ message: "Plant removed successfully." });
  } catch (error) {
    next(error);
  }
};

const updatePlantGrowth = async (req, res, next) => {
  try {
    const { plotId, xpGained } = req.body;
    if (!plotId) {
      return res.status(400).json({ message: "Invalid Plot id." });
    }
    const userId = req.user._id;
    const found = await withTransaction(async (client) => {
      const plot = isUuid(plotId)
        ? await Garden.getPlot(userId, plotId, client, { forUpdate: true })
        : null;
      if (!plot || !plot.plant) return false;

      const currentXP = plot.currentXP + toInt(xpGained, 0);
      const plantStatus =
        currentXP >= plot.plant.xpValue ? "ready to harvest" : plot.plantStatus;
      await Garden.updatePlot(plotId, { currentXP, plantStatus }, client);
      return true;
    });
    if (!found) {
      return res.status(404).json({ message: "Plot not found in the garden" });
    }
    res.status(200).json({ message: "Growth updated successfully" });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  plantSeed,
  getGarden,
  harvestPlant,
  removePlant,
  updatePlantGrowth,
};

const Garden = require("../models/Garden");
const { isUuid } = require("../utils/validate");

const displayPlant = async (req, res, next) => {
  try {
    const { plantId } = req.body;
    if (!plantId) {
      return res.status(400).json({ message: "Could't find plant id." });
    }
    const userId = req.user._id;
    if (!isUuid(plantId) || !(await Garden.isHarvested(userId, plantId))) {
      return res
        .status(403)
        .json({ message: "You don't own this plant in your inventory." });
    }
    if (await Garden.isDisplayed(userId, plantId)) {
      return res
        .status(403)
        .json({ message: "You already have this on your display." });
    }
    await Garden.addToDisplay(userId, plantId);
    const windowDisplay = await Garden.listDisplay(userId);
    res.status(200).json({
      message: "Placed plant in the window successfully",
      windowDisplay,
    });
  } catch (error) {
    next(error);
  }
};

const getDisplay = async (req, res, next) => {
  try {
    const windowDisplay = await Garden.listDisplay(req.user._id);
    res.status(200).json({ windowDisplay });
  } catch (error) {
    next(error);
  }
};

module.exports = { displayPlant, getDisplay };

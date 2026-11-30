const PomodoroSession = require("../models/PomodoroSession");
const Garden = require("../models/Garden");
const User = require("../models/User");
const { withTransaction } = require("../config/db");
const { isUuid } = require("../utils/validate");

const startSession = async (req, res, next) => {
  try {
    const { plotId, timeDuration } = req.body;
    if (!plotId || !timeDuration || !isUuid(plotId)) {
      return res.status(403).json({ message: "Invalid Plot ID." });
    }
    const duration = Number(timeDuration);
    if (!PomodoroSession.ALLOWED_DURATIONS.includes(duration)) {
      return res.status(400).json({
        message: "Session length must be 5–60 minutes in steps of 5.",
      });
    }
    const sessionDetail = await PomodoroSession.create({
      userId: req.user._id,
      plotId,
      timeDuration: duration,
    });
    res.status(201).json({ message: "Session Started.", sessionDetail });
  } catch (error) {
    next(error);
  }
};

const completeSession = async (req, res, next) => {
  try {
    const { sessionId } = req.body;
    const userId = req.user._id;

    const result = await withTransaction(async (client) => {
      const session = isUuid(sessionId)
        ? await PomodoroSession.findByIdForUser(sessionId, userId, client)
        : null;
      if (!session) {
        return { status: 404, body: { message: "Session not found." } };
      }
      const plot = await Garden.getPlot(userId, session.plotId, client, {
        forUpdate: true,
      });
      if (!plot || !plot.plant) {
        return {
          status: 404,
          body: { message: "Plot not found in the garden" },
        };
      }

      const currentXP = plot.currentXP + session.timeDuration;
      const plantStatus =
        currentXP >= plot.plant.xpValue ? "ready to harvest" : plot.plantStatus;
      await Garden.updatePlot(plot._id, { currentXP, plantStatus }, client);
      const totalXP = await User.addTotalXP(
        userId,
        session.timeDuration,
        client,
      );
      const updated = await PomodoroSession.update(
        session._id,
        {
          status: session.status,
          sessionCompleted: session.sessionCompleted + 1,
        },
        client,
      );

      return {
        status: 201,
        body: { message: "Completed a session.", session: updated, user: totalXP },
      };
    });

    res.status(result.status).json(result.body);
  } catch (error) {
    next(error);
  }
};

const stopSession = async (req, res, next) => {
  try {
    const { sessionId } = req.body;
    if (!sessionId) {
      return res.status(404).json({ message: "Session not found." });
    }
    const userId = req.user._id;

    const result = await withTransaction(async (client) => {
      const session = isUuid(sessionId)
        ? await PomodoroSession.findByIdForUser(sessionId, userId, client)
        : null;
      if (!session) {
        return { status: 404, body: { message: "Session not found." } };
      }

      const diff = Date.now() - new Date(session.startTime).getTime();
      const sessionInMin = Math.floor(diff / (1000 * 60));
      if (sessionInMin > session.timeDuration) {
        return { status: 500, body: { message: "Invalid Session Details." } };
      }
      if (sessionInMin === 0) {
        await PomodoroSession.update(
          session._id,
          { status: "canceled", sessionCompleted: session.sessionCompleted },
          client,
        );
        return {
          status: 200,
          body: { message: "Session canceled. No XP gained." },
        };
      }

      const plot = await Garden.getPlot(userId, session.plotId, client, {
        forUpdate: true,
      });
      if (!plot || !plot.plant) {
        return {
          status: 404,
          body: { message: "Plot not found in the garden" },
        };
      }
      // Same order as before: readiness is checked against the XP the plot
      // had before this partial session is added.
      const plantStatus =
        plot.currentXP >= plot.plant.xpValue
          ? "ready to harvest"
          : plot.plantStatus;
      await Garden.updatePlot(
        plot._id,
        { currentXP: plot.currentXP + sessionInMin, plantStatus },
        client,
      );
      await User.addTotalXP(userId, sessionInMin, client);
      await PomodoroSession.update(
        session._id,
        { status: "canceled", sessionCompleted: session.sessionCompleted },
        client,
      );
      return { status: 200, body: { message: "Session stopped early." } };
    });

    res.status(result.status).json(result.body);
  } catch (error) {
    next(error);
  }
};

module.exports = { startSession, completeSession, stopSession };

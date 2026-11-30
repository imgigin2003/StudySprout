const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { isUuid } = require("../utils/validate");

const protect = async (req, res, next) => {
  try {
    const JWT_SECRET = process.env.JWT_SECRET;

    if (!JWT_SECRET) {
      console.error("JWT_SECRET is not defined in environment variables");
      return res.status(500).json({ message: "Server configuration error" });
    }

    let token = req.headers.authorization;
    if (token && token.startsWith("Bearer")) {
      token = token.split(" ")[1];
      const decoded = jwt.verify(token, JWT_SECRET);
      // Tokens issued by the old MongoDB backend carry ObjectIds, not UUIDs.
      const user = isUuid(decoded.id) ? await User.findById(decoded.id) : null;
      if (!user) {
        return res
          .status(401)
          .json({ message: "Not authorized, user not found" });
      }
      req.user = user;
      next();
    } else {
      res.status(401).json({ message: "Not authorized, no token" });
    }
  } catch (error) {
    console.error("Error Authorizing the User. ", error);
    res.status(401).json({ message: "Not authorized, token failed" });
  }
};

module.exports = { protect };

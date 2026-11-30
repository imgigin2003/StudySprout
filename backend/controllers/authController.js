const User = require("../models/User");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");

const UNIQUE_VIOLATION = "23505";

const newUser = async (req, res, next) => {
  try {
    const { email, password, name, gardenName } = req.body;
    if (!email || !password || !name) {
      return res
        .status(400)
        .json({ message: "Name, email and password are required" });
    }
    const existingUser = await User.findByEmailWithPassword(email);
    if (existingUser) {
      return res.status(400).json({ message: "Email already in use" });
    }
    const user = await User.create({ email, password, name, gardenName });
    res.status(201).json({
      message: "User created successfully",
      user: { ...user, garden: [], harvestedPlants: [], windowDisplay: [] },
    });
  } catch (error) {
    if (error.code === UNIQUE_VIOLATION) {
      return res.status(400).json({ message: "Email already in use" });
    }
    next(error);
  }
};

const loginUser = async (req, res, next) => {
  const { email, password } = req.body;
  try {
    if (!email || !password) {
      return res.status(400).json({ message: "Invalid credentials" });
    }
    const user = await User.findByEmailWithPassword(email);
    if (!user) {
      return res.status(400).json({ message: "Invalid credentials" });
    }
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid credentials" });
    }
    // JWT token expires in 5 days (120 hours)
    const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, {
      expiresIn: "5d",
    });
    res.json({ message: "Login successful", token });
  } catch (error) {
    next(error);
  }
};

const forgotPassword = async (req, res, next) => {
  const { email } = req.body;
  try {
    const user = email ? await User.findByEmailWithPassword(email) : null;
    if (!user) {
      return res.json({
        message: "If an account exists, a reset link has been sent.",
      });
    }

    const resetToken = crypto.randomBytes(20).toString("hex");
    await User.setResetToken(
      user.id,
      resetToken,
      new Date(Date.now() + 3600000),
    );

    console.log(`Reset Token for ${email}: ${resetToken}`);

    res.json({
      message: "Reset token generated (Check console for local testing)",
      resetToken,
    });
  } catch (error) {
    next(error);
  }
};

const resetPassword = async (req, res, next) => {
  const { resetToken, newPassword } = req.body;
  try {
    const user =
      resetToken && newPassword
        ? await User.findByValidResetToken(resetToken)
        : null;

    if (!user) {
      return res
        .status(400)
        .json({ message: "Invalid or expired reset token" });
    }

    await User.resetPassword(user._id, newPassword);

    res.json({ message: "Password has been reset successfully" });
  } catch (error) {
    next(error);
  }
};

const getUserProfile = async (req, res, next) => {
  try {
    const user = await User.getProfile(req.user._id);
    return res.json({ user });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  newUser,
  loginUser,
  forgotPassword,
  resetPassword,
  getUserProfile,
};

const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

const protect = async (req, res, next) => {
  let token;
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    try {
      token = req.headers.authorization.split(" ")[1];
      if (!token) {
        return res.status(401).json({ message: "Not authorized, no token" });
      }

      // Personal CLI / automation bearer token
      if (token.startsWith("db_live_")) {
        const apiTokenHash = crypto
          .createHash("sha256")
          .update(token)
          .digest("hex");
        const user = await User.findOne({ apiTokenHash }).select(
          "-password -apiTokenHash"
        );
        if (!user) {
          return res
            .status(401)
            .json({ message: "Invalid or revoked API token" });
        }

        await User.findByIdAndUpdate(
          user._id,
          { lastActive: new Date() },
          { timestamps: false }
        );

        req.user = user;
        return next();
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select(
        "-password -apiTokenHash"
      );

      if (!user) {
        return res.status(401).json({ message: "Not authorized, user not found" });
      }

      if (decoded.tokenVersion !== user.tokenVersion) {
        return res.status(401).json({ message: "Session expired" });
      }

      // Record activity for this authenticated request so "active Xh ago" is possible
      await User.findByIdAndUpdate(
        decoded.id,
        { lastActive: new Date() },
        { timestamps: false }
      );

      req.user = user;
      next();

    } catch (err) {
      return res.status(401).json({ message: "Not authorized, invalid token" });
    }
  } else {
    return res.status(401).json({ message: "Not authorized, no token" });
  }
};

module.exports = { protect };

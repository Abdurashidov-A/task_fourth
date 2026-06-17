const jwt = require("jsonwebtoken");
const pool = require("../db");
require("dotenv").config();

const authMiddleware = async (req, res, next) => {
  try {
    // 1. get Authorization header
    const authHeader = req.headers.authorization;

    // 2. check if token exists
    if (!authHeader) {
      return res.status(401).json({
        message: "Authorization token is required",
      });
    }

    // 3. verify token
    if (!authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Invalid authorization format" });
    }

    const token = authHeader.split(" ")[1];

    if (!token) {
      return res.status(401).json({
        message: "Token is missing",
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // 4. find user in database
    const userResult = await pool.query(
      `SELECT id,name,email,status
       FROM users
       WHERE id = $1`,
      [decoded.id],
    );

    // 5. if user not found -> 401
    if (userResult.rows.length === 0) {
      return res.status(401).json({
        message: "User no longer exists",
      });
    }

    // 6. if user blocked -> 403
    const user = userResult.rows[0];

    if (user.status === "blocked") {
      return res.status(403).json({
        message: "User is blocked",
      });
    }

    // 7. save user to req.user
    req.user = user;

    // 8. next()
    next();
  } catch (error) {
    // 9. handle invalid token
    console.error("Auth middleware error:", error.message);

    if (error.name === "JsonWebTokenError") {
      return res.status(401).json({
        message: "Invalid token",
      });
    }

    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        message: "Token expired",
      });
    }

    res.status(500).json({
      message: "Authorization failed",
    });
  }
};

module.exports = authMiddleware;

const express = require("express");
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const pool = require("../db");
const jwt = require("jsonwebtoken");

const router = express.Router();

router.post("/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    // important: simple validation for empty fields.
    if (!name || !email || !password) {
      return res.status(400).json({
        message: "Name, email and password are required",
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    // note: this token will be used later for email confirmation
    const confirmationToken = crypto.randomBytes(32).toString("hex");

    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash, confirmation_token)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, status, created_at`,
      [name, email, passwordHash, confirmationToken],
    );

    const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";

    console.log(
      `Confirmation link: ${frontendUrl}/confirm/${confirmationToken}`,
    );
    res.status(201).json({
      message:
        "Registration successful. Please check your email for confirmation.",
      user: result.rows[0],
    });
  } catch (error) {
    // important: PostgreSQL unique violation error code
    if (error.code === "23505") {
      return res.status(409).json({
        message: "User with this email already exists",
      });
    }

    console.error("Register error:", error);

    res.status(500).json({
      message: "Registration failed",
    });
  }
});

router.get("/confirm/:token", async (req, res) => {
  try {
    const { token } = req.params;

    // important: token is required because it identifies the user confirmation request
    if (!token) {
      return res.status(400).json({
        message: "Confirmation token is required",
      });
    }

    const userResult = await pool.query(
      `SELECT id, name, email, status
       FROM users
       WHERE confirmation_token = $1`,
      [token],
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({
        message: "Invalid or expired confirmation link",
      });
    }

    const user = userResult.rows[0];

    // nota bene: blocked user should stay blocked after clicking confirmation link
    if (user.status === "blocked") {
      return res.status(403).json({
        message:
          "User is blocked. Email confirmation did not change the status.",
      });
    }

    const updatedUser = await pool.query(
      `UPDATE users 
       SET status = 'active',
           confirmation_token = NULL
       WHERE id = $1
       RETURNING id, name, email, status`,
      [user.id],
    );

    res.json({
      message: "Email confirmed successfully",
      user: updatedUser.rows[0],
    });
  } catch (error) {
    console.error("Confirm error:", error);

    res.status(500).json({
      message: "Email confirmation failed",
    });
  }
});

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    // 1. validate empty fields
    if (!email?.trim() || !password?.trim()) {
      return res.status(400).json({
        message: "Email and Password are required",
      });
    }

    // 2. find user by email using LOWER(email)
    const userResult = await pool.query(
      `SELECT id,name,email,password_hash,status
       FROM users
       WHERE LOWER(email)=LOWER($1)`,
      [email],
    );

    // 3. if user not found -> 401
    if (userResult.rows.length === 0) {
      return res.status(401).json({
        message: "Invalid email or password",
      });
    }

    const user = userResult.rows[0];

    // 4. if user.status === "blocked" -> 403
    if (user.status === "blocked") {
      return res.status(403).json({
        message: "Sorry but you're blocked",
      });
    }

    // 5. bcrypt.compare(password, user.password_hash)
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);

    // 6. if password wrong -> 401
    if (!isPasswordValid) {
      return res.status(401).json({
        message: "Invalid email or password",
      });
    }

    // 7. update last_login_at
    const updatedUserResult = await pool.query(
      `UPDATE users 
       SET last_login_at = CURRENT_TIMESTAMP
       WHERE id = $1 
       RETURNING id,name,email,status,last_login_at`,
      [user.id],
    );
    const updatedUser = updatedUserResult.rows[0];

    // 8. create jwt token
    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
      },
      process.env.JWT_SECRET,
      { expiresIn: "1d" },
    );

    // 9. return token + user
    res.json({
      message: "Login successfull",
      token,
      user: updatedUser,
    });
  } catch (error) {
    console.error("Login error:", error);

    res.status(500).json({
      message: "Login failed",
    });
  }
});

module.exports = router;

const express = require("express");
const pool = require("../db");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/", authMiddleware, async (req, res) => {
  try {
    const usersResult = await pool.query(
      `SELECT id, name, email, status, last_login_at, created_at
       FROM users
       ORDER BY last_login_at DESC NULLS LAST, created_at DESC`,
    );

    res.json({
      message: "Users fetched successfully",
      currentUser: req.user,
      users: usersResult.rows,
    });
  } catch (error) {
    console.error("Get users error:", error);

    res.status(500).json({
      message: "Failed to fetch users",
    });
  }
});

router.patch("/block", authMiddleware, async (req, res) => {
  try {
    const { ids } = req.body;

    // 1. check ids is array
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        message: "Please select at least one user",
      });
    }

    const isValidIds = ids.every((id) => Number.isInteger(id));

    if (!isValidIds) {
      return res.status(400).json({
        message: "All ids must be numbers",
      });
    }
    // 2. update users status to blocked
    const updatedUsersResult = await pool.query(
      `UPDATE users
        SET status = 'blocked'
        WHERE id = ANY($1::int[])
        RETURNING id,name,email,status`,
      [ids],
    );

    if (updatedUsersResult.rows.length === 0) {
      return res
        .status(404)
        .json({ message: "No users found with provided ids" });
    }

    // 3. check if current user id is inside ids
    const isCurrentUserBlocked = ids.includes(req.user.id);

    // 4. return message
    res.json({
      message: "Users blocked successfully",
      blockedCurrentUser: isCurrentUserBlocked,
      users: updatedUsersResult.rows,
    });
  } catch (error) {
    console.error("Block users error:", error);

    res.status(500).json({
      message: "Failed to block users",
    });
  }
});

router.patch("/unblock", authMiddleware, async (req, res) => {
  try {
    const { ids } = req.body;

    // 1. check ids is array
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        message: "Please select at least one user",
      });
    }

    const isValidIds = ids.every((id) => Number.isInteger(id));

    if (!isValidIds) {
      return res.status(400).json({
        message: "All ids must be numbers",
      });
    }
    // 2. update users status to blocked
    const updatedUsersResult = await pool.query(
      `UPDATE users
        SET status = 'active'
        WHERE id = ANY($1::int[])
        RETURNING id,name,email,status`,
      [ids],
    );

    if (updatedUsersResult.rows.length === 0) {
      return res
        .status(404)
        .json({ message: "No users found with provided ids" });
    }

    // 3. check if current user id is inside ids
    const isCurrentUserBlocked = ids.includes(req.user.id);

    // 4. return message
    res.json({
      message: "Users unblocked successfully",
      blockedCurrentUser: isCurrentUserBlocked,
      users: updatedUsersResult.rows,
    });
  } catch (error) {
    console.error("Active users error:", error);

    res.status(500).json({
      message: "Failed to active users",
    });
  }
});

router.delete("/", authMiddleware, async (req, res) => {
  try {
    const { ids } = req.body;

    // 1. check ids is array
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        message: "Please select at least one user",
      });
    }

    const isValidIds = ids.every((id) => Number.isInteger(id));

    if (!isValidIds) {
      return res.status(400).json({
        message: "All ids must be numbers",
      });
    }
    // 2. update users status to blocked
    const deletedUsersResult = await pool.query(
      `DELETE FROM users
        WHERE id = ANY($1::int[])
        RETURNING id,name,email`,
      [ids],
    );

    if (deletedUsersResult.rows.length === 0) {
      return res
        .status(404)
        .json({ message: "No users found with provided ids" });
    }

    // 3. check if current user id is inside ids
    const isCurrentUserDeleted = ids.includes(req.user.id);

    // 4. return message
    res.json({
      message: "Users deleted successfully",
      deletedCurrentUser: isCurrentUserDeleted,
      users: deletedUsersResult.rows,
    });
  } catch (error) {
    console.error("Delete users error", error);

    res.status(500).json({
      message: "Failed to delete users",
    });
  }
});

router.delete("/unverified", authMiddleware, async (req, res) => {
  try {
    // 1. delete users where status = unverified
    const deletedUsersResult = await pool.query(
      `DELETE FROM users
        WHERE status = 'unverified'
        RETURNING id,name,email,status`,
    );

    // 2. check if current user was deleted
    const deletedCurrentUser = deletedUsersResult.rows.some(
      (user) => user.id === req.user.id,
    );

    // 3. return response
    res.json({
      message:
        deletedUsersResult.rows.length > 0
          ? "Unverified users deleted successfully"
          : "No unverified users found",
      deletedCurrentUser,
      users: deletedUsersResult.rows,
    });
  } catch (error) {
    console.error("Delete unverified users error:", error);

    res.status(500).json({
      message: "Failed to delete unverified users",
    });
  }
});
module.exports = router;

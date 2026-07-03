const db = require("../config/db");

const bcrypt = require("bcryptjs");

const jwt = require("jsonwebtoken");

exports.login = async (req, res) => {
  try {

    const { email, password } = req.body;

    const [rows] = await db.query(
      "SELECT * FROM users WHERE email=?",
      [email]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        message: "Invalid email"
      });
    }

    const user = rows[0];

    let valid = false;

    if (user.password.startsWith("$2")) {
      valid = await bcrypt.compare(password, user.password);
    } else {
      valid = password === user.password;
    }

    if (!valid) {
      return res.status(401).json({
        message: "Wrong password"
      });
    }

    const token = jwt.sign(
      {
        id: user.id,
        role: user.role
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "7d"
      }
    );

    res.json({
      token,
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        role: user.role
      }
    });

  } catch (err) {
    console.log(err);

    res.status(500).json({
      message: "Server Error"
    });
  }
};

exports.register = async (req, res) => {
  try {

    const {
      full_name,
      email,
      password,
      phone,
      role
    } = req.body;

    const [exists] = await db.query(
      "SELECT * FROM users WHERE email=?",
      [email]
    );

    if (exists.length > 0) {
      return res.status(400).json({
        message: "Email already exists"
      });
    }

    const hashed = await bcrypt.hash(password, 10);

    await db.query(
      `INSERT INTO users
      (full_name,email,password,phone,role)
      VALUES (?,?,?,?,?)`,
      [
        full_name,
        email,
        hashed,
        phone,
        role || "Student"
      ]
    );

    res.json({
      success: true,
      message: "Registration Successful"
    });

  } catch (err) {

    console.log(err);

    res.status(500).json({
      message: "Server Error"
    });

  }
};


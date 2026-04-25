const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Member = require('../models/Member');
const { protect } = require('../middleware/auth');
const {
  sendVerificationEmail,
  sendWelcomeEmail
} = require('../utils/email');
const { log } = require('console');

const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '30d' });

// ─── POST /api/auth/register ──────────────────────────────────────────────────
// Register a new member account
router.post('/register', async (req, res) => {
  try {
    const { name, email, password, phone } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: 'Name, email and password are required' });
    }
    if (password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(400).json({ success: false, message: 'Email already registered' });
    }

    const user = new User({ name: name.trim(), email, password, role: 'member' });
    const verifyToken = user.generateVerificationToken();
    await user.save();

    const verifyUrl = `${process.env.FRONTEND_URL}/verify-email/${verifyToken}`;
    try {
      await sendVerificationEmail(email, name, verifyUrl);
    } catch (emailErr) {
      console.error('Verification email failed:', emailErr.message);
    }

    res.status(201).json({
      success: true,
      message: 'Account created! Please check your email to verify your account.'
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── POST /api/auth/admin-register ───────────────────────────────────────────
// Register a new admin (max 2, requires secret code)
router.post('/admin-register', async (req, res) => {
  try {
    const { name, email, password, adminCode } = req.body;

    if (!name || !email || !password || !adminCode) {
      return res.status(400).json({ success: false, message: 'All fields including admin code are required' });
    }

    if (adminCode !== process.env.ADMIN_SECRET_CODE) {
      return res.status(403).json({ success: false, message: 'Invalid admin registration code' });
    }

    const adminCount = await User.countDocuments({ role: 'admin' });
    if (adminCount >= 2) {
      return res.status(403).json({ success: false, message: 'Maximum number of admin accounts (2) already created' });
    }

    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(400).json({ success: false, message: 'Email already registered' });
    }

    if (password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    const user = new User({ name: name.trim(), email, password, role: 'admin' });
    const verifyToken = user.generateVerificationToken();
    await user.save();

    const verifyUrl = `${process.env.FRONTEND_URL}/verify-email/${verifyToken}`;
    try {
      await sendVerificationEmail(email, name, verifyUrl);
    } catch (emailErr) {
      console.error('Admin verification email failed:', emailErr.message);
    }

    res.status(201).json({
      success: true,
      message: 'Admin account created! Please verify your email.'
    });
  } catch (err) {
    console.error('Admin register error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── GET /api/auth/verify/:token ─────────────────────────────────────────────
// Verify email address via token link

router.get('/verify/:token', async (req, res) => {
  try {
    const hashedToken = crypto
      .createHash('sha256')
      .update(req.params.token)
      .digest('hex');

    const user = await User.findOne({
      emailVerificationToken: hashedToken,
      emailVerificationExpires: { $gt: Date.now() }
    });

    if (!user) {
      console.log("❌ USER NOT FOUND OR TOKEN INVALID");
      return res.status(400).json({ message: 'Invalid or expired token' });
    }

    user.isEmailVerified = true;
    user.emailVerificationToken = undefined;
    user.emailVerificationExpires = undefined;

    await user.save();

    console.log("✅ USER VERIFIED:", user.email);

    res.json({ success: true });

  } catch (err) {
    console.error("VERIFY ERROR:", err);
    res.status(500).json({ message: 'Verification failed' });
  }
});

// ─── POST /api/auth/login ─────────────────────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    console.log("heloooo")
    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(400).json({ success: false, message: 'Invalid email or password' });
    }

    if (!user.isEmailVerified) {
      return res.status(400).json({
        success: false,
        message: 'Please verify your email before logging in.',
        needsVerification: true
      });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(400).json({ success: false, message: 'Invalid email or password' });
    }

    const token = signToken(user._id);

    // Fetch linked member profile if role is member
    let member = null;
    if (user.role === 'member') {
      member = await Member.findOne({ userId: user._id });
    }

    res.json({
      success: true,
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      },
      member
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────
// Get current user + member profile (used on refresh)
router.get('/me', protect, async (req, res) => {
  try {
    let member = null;
    if (req.user.role === 'member') {
      member = await Member.findOne({ userId: req.user._id });
    }

    res.json({
      success: true,
      user: {
        id: req.user._id,
        name: req.user.name,
        email: req.user.email,
        role: req.user.role
      },
      member
    });
  } catch (err) {
    console.error('Me error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;

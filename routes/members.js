const express = require('express');
const router = express.Router();
const { addMonths } = require('date-fns');
const Member = require('../models/Member');
const User = require('../models/User');
const { protect, adminOnly } = require('../middleware/auth');
const {
  sendRenewalEmail,
  sendAdminRenewalNotification,
  sendNewMemberEmail
} = require('../utils/email');

// ─── Helper: get all admin emails ────────────────────────────────────────────
const getAdminEmails = async () => {
  const admins = await User.find({ role: 'admin' });
  return admins.map(a => a.email);
};

// ═══════════════════════════════════════════════════════════════════════════════
// ADMIN ROUTES
// ═══════════════════════════════════════════════════════════════════════════════

// ─── GET /api/members ─────────────────────────────────────────────────────────
// List all members with optional search, filter, pagination
router.get('/', protect, adminOnly, async (req, res) => {
  try {
    const {
      search = '',
      page = 1,
      limit = 50,
      isActive,
      hasPersonalTrainer,
      subscriptionType
    } = req.query;

    const query = {};

    // Text search across name, email, phone
    if (search.trim()) {
      const regex = new RegExp(search.trim(), 'i');
      query.$or = [
        { name: regex },
        { email: regex },
        { phone: regex },
        { address: regex }
      ];
    }

    // Filters
    if (isActive !== undefined) query.isActive = isActive === 'true';
    if (hasPersonalTrainer !== undefined) query.hasPersonalTrainer = hasPersonalTrainer === 'true';
    if (subscriptionType) query.subscriptionType = parseInt(subscriptionType);

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const total = await Member.countDocuments(query);
    const members = await Member.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    res.json({
      success: true,
      members,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / parseInt(limit)),
        limit: parseInt(limit)
      }
    });
  } catch (err) {
    console.error('Get members error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── POST /api/members ────────────────────────────────────────────────────────
// Add a new member (admin only)
router.post('/', protect, adminOnly, async (req, res) => {
  try {
    const {
      name, email, address, phone,
      weight, height,
      subscriptionType, paymentType, feeAmount,
      hasPersonalTrainer, personalTrainerName,
      joiningDate, transactionId, notes
    } = req.body;

    if (!name || !email || !address || !subscriptionType || !paymentType) {
      return res.status(400).json({
        success: false,
        message: 'Name, email, address, subscription type and payment type are required'
      });
    }

    // Calculate next due date
    const startDate = joiningDate ? new Date(joiningDate) : new Date();
    const nextDueDate = addMonths(startDate, parseInt(subscriptionType));

    // Check if a user account exists with this email
    const existingUser = await User.findOne({ email: email.toLowerCase() });

    const member = new Member({
      userId: existingUser?._id || null,
      name: name.trim(),
      email: email.toLowerCase().trim(),
      address: address.trim(),
      phone: phone?.trim() || '',
      weight: weight ? parseFloat(weight) : null,
      height: height ? parseFloat(height) : null,
      joiningDate: startDate,
      subscriptionType: parseInt(subscriptionType),
      paymentType,
      feeAmount: parseFloat(feeAmount) || 0,
      lastFeesPaidDate: startDate,
      nextDueDate,
      hasPersonalTrainer: Boolean(hasPersonalTrainer),
      personalTrainerName: hasPersonalTrainer ? (personalTrainerName?.trim() || '') : '',
      feeHistory: [{
        amount: parseFloat(feeAmount) || 0,
        paidDate: startDate,
        paymentType,
        subscriptionMonths: parseInt(subscriptionType),
        nextDueDate,
        transactionId: transactionId?.trim() || '',
        notes: notes?.trim() || ''
      }]
    });

    await member.save();

    // Send welcome email to new member
    try {
      await sendNewMemberEmail(email, name, startDate, parseInt(subscriptionType), nextDueDate);
    } catch (e) {
      console.error('New member email failed:', e.message);
    }

    res.status(201).json({ success: true, member, message: 'Member added successfully' });
  } catch (err) {
    console.error('Add member error:', err);
    if (err.code === 11000) {
      return res.status(400).json({ success: false, message: 'A member with this email already exists' });
    }
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── PUT /api/members/:id ─────────────────────────────────────────────────────
// Update member details (admin only)
router.put('/:id', protect, adminOnly, async (req, res) => {
  try {
    const {
      name, email, address, phone,
      weight, height,
      hasPersonalTrainer, personalTrainerName,
      isActive, subscriptionType
    } = req.body;

    const member = await Member.findById(req.params.id);
    if (!member) {
      return res.status(404).json({ success: false, message: 'Member not found' });
    }

    // Update fields
    if (name !== undefined) member.name = name.trim();
    if (email !== undefined) member.email = email.toLowerCase().trim();
    if (address !== undefined) member.address = address.trim();
    if (phone !== undefined) member.phone = phone.trim();
    if (weight !== undefined) member.weight = weight ? parseFloat(weight) : null;
    if (height !== undefined) member.height = height ? parseFloat(height) : null;
    if (hasPersonalTrainer !== undefined) member.hasPersonalTrainer = Boolean(hasPersonalTrainer);
    if (personalTrainerName !== undefined) member.personalTrainerName = personalTrainerName.trim();
    if (isActive !== undefined) member.isActive = Boolean(isActive);
    if (subscriptionType !== undefined) member.subscriptionType = parseInt(subscriptionType);

    // Re-link userId if email changed and user account exists
    if (email) {
      const existingUser = await User.findOne({ email: email.toLowerCase() });
      member.userId = existingUser?._id || member.userId;
    }

    await member.save();
    res.json({ success: true, member, message: 'Member updated successfully' });
  } catch (err) {
    console.error('Update member error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── DELETE /api/members/:id ──────────────────────────────────────────────────
// Delete a member (admin only)
router.delete('/:id', protect, adminOnly, async (req, res) => {
  try {
    const member = await Member.findByIdAndDelete(req.params.id);
    if (!member) {
      return res.status(404).json({ success: false, message: 'Member not found' });
    }
    res.json({ success: true, message: 'Member deleted successfully' });
  } catch (err) {
    console.error('Delete member error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── POST /api/members/:id/renew ──────────────────────────────────────────────
// Renew a member's subscription (admin only)
router.post('/:id/renew', protect, adminOnly, async (req, res) => {
  try {
    const { subscriptionMonths, paymentType, feeAmount, transactionId, notes } = req.body;
      console.log(subscriptionMonths, paymentType, feeAmount, transactionId, notes);
      
    if (!subscriptionMonths || !paymentType) {
      return res.status(400).json({ success: false, message: 'Subscription months and payment type are required' });
    }

    const member = await Member.findById(req.params.id);
    if (!member) {
      return res.status(404).json({ success: false, message: 'Member not found' });
    }

    // Calculate new due date from today or current nextDueDate (whichever is later)
    const baseDate = member.nextDueDate && new Date(member.nextDueDate) > new Date()
      ? new Date(member.nextDueDate)
      : new Date();
    const newDueDate = addMonths(baseDate, parseInt(subscriptionMonths));

    const paidDate = new Date();

    // Add to fee history
    member.feeHistory.push({
      amount: parseFloat(feeAmount) || 0,
      paidDate,
      paymentType,
      subscriptionMonths: parseInt(subscriptionMonths),
      nextDueDate: newDueDate,
      transactionId: transactionId?.trim() || '',
      notes: notes?.trim() || ''
    });

    // Update member main fields
    member.lastFeesPaidDate = paidDate;
    member.nextDueDate = newDueDate;
    member.subscriptionType = parseInt(subscriptionMonths);
    member.paymentType = paymentType;
    member.feeAmount = parseFloat(feeAmount) || 0;
    member.isActive = true;

    // Reset reminder flags so reminders go out again near next due date
    member.reminder1Sent = false;
    member.reminder2Sent = false;

    await member.save();

    // Send renewal confirmation to member
    try {
      await sendRenewalEmail(
        member.email, member.name, newDueDate,
        parseInt(subscriptionMonths), paymentType,
        parseFloat(feeAmount) || 0
      );
    } catch (e) {
      console.error('Renewal email to member failed:', e.message);
    }

    // Notify all admins
    try {
      const adminEmails = await getAdminEmails();
      await sendAdminRenewalNotification(adminEmails, {
        name: member.name,
        email: member.email,
        subscriptionMonths: parseInt(subscriptionMonths),
        paymentType,
        feeAmount: parseFloat(feeAmount) || 0,
        nextDueDate: newDueDate
      });
    } catch (e) {
      console.error('Renewal email to admin failed:', e.message);
    }

    res.json({ success: true, member, message: 'Subscription renewed successfully' });
  } catch (err) {
    console.error('Renew member error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── GET /api/members/:id/fee-history ─────────────────────────────────────────
// Get fee history for a specific member (admin)
router.get('/:id/fee-history', protect, adminOnly, async (req, res) => {
  try {
    const member = await Member.findById(req.params.id).select('name email feeHistory');
    if (!member) {
      return res.status(404).json({ success: false, message: 'Member not found' });
    }
    res.json({ success: true, feeHistory: member.feeHistory.sort((a, b) => new Date(b.paidDate) - new Date(a.paidDate)) });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});


// ─── PUT /api/members/me/weight ───────────────────────────────────────────────
// Member updates their own weight
router.put('/me/weight', protect, async (req, res) => {
  try {
    if (req.user.role !== 'member') {
      return res.status(403).json({ success: false, message: 'Only members can update weight' });
    }

    const { weight } = req.body;
    if (!weight || isNaN(parseFloat(weight)) || parseFloat(weight) <= 0) {
      return res.status(400).json({ success: false, message: 'Valid weight is required' });
    }

    const member = await Member.findOne({ userId: req.user._id });
    if (!member) {
      return res.status(404).json({ success: false, message: 'Member profile not found. Please contact admin.' });
    }

    member.weight = parseFloat(weight);
    await member.save();

    res.json({ success: true, member, message: 'Weight updated successfully' });
  } catch (err) {
    console.error('Update weight error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── GET /api/members/me/profile ─────────────────────────────────────────────
// Member gets their own full profile
router.get('/me/profile', protect, async (req, res) => {
  try {
    if (req.user.role !== 'member') {
      return res.status(403).json({ success: false, message: 'Members only' });
    }

    const member = await Member.findOne({ userId: req.user._id });
    if (!member) {
      return res.status(404).json({ success: false, message: 'Member profile not found' });
    }

    res.json({ success: true, member });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── GET /api/members/me/fee-history ─────────────────────────────────────────
// Member gets their own fee history
router.get('/me/fee-history', protect, async (req, res) => {
  try {
    if (req.user.role !== 'member') {
      return res.status(403).json({ success: false, message: 'Members only' });
    }

    const member = await Member.findOne({ userId: req.user._id }).select('feeHistory name email');
    if (!member) {
      return res.status(404).json({ success: false, message: 'Member profile not found' });
    }

    const sorted = [...member.feeHistory].sort(
      (a, b) => new Date(b.paidDate) - new Date(a.paidDate)
    );

    res.json({ success: true, feeHistory: sorted });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;

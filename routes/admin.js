const express = require('express');
const router = express.Router();
const { differenceInDays, startOfDay } = require('date-fns');
const Member = require('../models/Member');
const { protect, adminOnly } = require('../middleware/auth');

// ─── GET /api/admin/stats ─────────────────────────────────────────────────────
// Dashboard statistics
router.get('/stats', protect, adminOnly, async (req, res) => {
  try {
    const all = await Member.find();
    const today = startOfDay(new Date());

    const active = all.filter(m => m.isActive);
    const expired = all.filter(m => {
      if (!m.isActive || !m.nextDueDate) return false;
      return new Date(m.nextDueDate) < today;
    });

    const expiring7 = all.filter(m => {
      if (!m.isActive || !m.nextDueDate) return false;
      const days = differenceInDays(startOfDay(new Date(m.nextDueDate)), today);
      return days >= 0 && days <= 7;
    });

    const expiring2 = all.filter(m => {
      if (!m.isActive || !m.nextDueDate) return false;
      const days = differenceInDays(startOfDay(new Date(m.nextDueDate)), today);
      return days >= 0 && days <= 2;
    });

    // Monthly revenue (current month based on feeHistory.paidDate)
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    let monthlyRevenue = 0;
    all.forEach(m => {
      m.feeHistory.forEach(h => {
        if (new Date(h.paidDate) >= monthStart) {
          monthlyRevenue += h.amount || 0;
        }
      });
    });

    // Total revenue all time
    let totalRevenue = 0;
    all.forEach(m => {
      m.feeHistory.forEach(h => { totalRevenue += h.amount || 0; });
    });

    // Subscription breakdown (active members only)
    const subBreakdown = { 1: 0, 3: 0, 6: 0, 12: 0 };
    active.forEach(m => {
      if (subBreakdown[m.subscriptionType] !== undefined) {
        subBreakdown[m.subscriptionType]++;
      }
    });

    // Payment type breakdown (across all history)
    const paymentBreakdown = {};
    all.forEach(m => {
      m.feeHistory.forEach(h => {
        paymentBreakdown[h.paymentType] = (paymentBreakdown[h.paymentType] || 0) + 1;
      });
    });

    // Recent joinings (last 30 days)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const recentJoins = all.filter(m => new Date(m.joiningDate) >= thirtyDaysAgo).length;

    res.json({
      success: true,
      stats: {
        total: all.length,
        active: active.length,
        inactive: all.filter(m => !m.isActive).length,
        withTrainer: all.filter(m => m.hasPersonalTrainer).length,
        expired: expired.length,
        expiring7: expiring7.length,
        expiring2: expiring2.length,
        monthlyRevenue,
        totalRevenue,
        recentJoins,
        subBreakdown,
        paymentBreakdown
      }
    });
  } catch (err) {
    console.error('Stats error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// ─── GET /api/admin/expiring?days=7 ──────────────────────────────────────────
// Members expiring in N days
router.get('/expiring', protect, adminOnly, async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 7;
    const today = startOfDay(new Date());

    const members = await Member.find({ isActive: true, nextDueDate: { $exists: true } });

    const expiring = members
      .map(m => ({
        ...m.toObject(),
        daysLeft: differenceInDays(startOfDay(new Date(m.nextDueDate)), today)
      }))
      .filter(m => m.daysLeft <= days)
      .sort((a, b) => a.daysLeft - b.daysLeft);

    res.json({ success: true, members: expiring });
  } catch (err) {
    console.error('Expiring error:', err);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

module.exports = router;

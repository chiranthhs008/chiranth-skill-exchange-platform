const express = require('express');
const User = require('../models/User');
const ExchangeRequest = require('../models/ExchangeRequest');
const Session = require('../models/Session');
const Review = require('../models/Review');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

// GET /api/admin/stats - RBAC protected platform overview
router.get('/stats', authenticate, requireRole('admin'), async (req, res, next) => {
  try {
    const [totalUsers, totalExchanges, totalSessions, completedSessions, totalReviews] = await Promise.all([
      User.countDocuments(),
      ExchangeRequest.countDocuments(),
      Session.countDocuments(),
      Session.countDocuments({ status: 'completed' }),
      Review.countDocuments(),
    ]);

    res.json({
      totalUsers,
      totalExchanges,
      totalSessions,
      completedSessions,
      totalReviews,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

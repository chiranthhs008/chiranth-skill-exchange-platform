const express = require('express');
const CreditTransaction = require('../models/CreditTransaction');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// GET /api/credits/history - Current user's credit balance and ledger
router.get('/history', authenticate, async (req, res, next) => {
  try {
    const transactions = await CreditTransaction.find({ user: req.user._id })
      .sort({ createdAt: -1 })
      .limit(50);

    res.json({
      balance: req.user.timeCredits,
      totalHoursTaught: req.user.totalHoursTaught,
      totalHoursLearned: req.user.totalHoursLearned,
      transactions,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

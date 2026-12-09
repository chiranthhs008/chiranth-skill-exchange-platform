const express = require('express');
const Review = require('../models/Review');
const Session = require('../models/Session');
const User = require('../models/User');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { createReviewSchema } = require('../validators/schemas');
const { createAndEmitNotification } = require('../utils/notify');

const router = express.Router();

// POST /api/reviews - Submit a rating & review for a completed session
router.post('/', authenticate, validate(createReviewSchema), async (req, res, next) => {
  try {
    const { sessionId, rating, comment } = req.body;
    const session = await Session.findById(sessionId);

    if (!session) {
      return res.status(404).json({ message: 'Session not found.' });
    }

    if (session.status !== 'completed') {
      return res.status(400).json({ message: 'You can only review a completed session.' });
    }

    const reviewerId = String(req.user._id);
    const isTeacher = String(session.teacher) === reviewerId;
    const isLearner = String(session.learner) === reviewerId;

    if (!isTeacher && !isLearner) {
      return res.status(403).json({ message: 'Only participants of the session can submit a review.' });
    }

    const revieweeId = isTeacher ? session.learner : session.teacher;

    const existing = await Review.findOne({ session: sessionId, reviewer: reviewerId });
    if (existing) {
      return res.status(409).json({ message: 'You have already reviewed this session.' });
    }

    const review = await Review.create({
      session: sessionId,
      reviewer: reviewerId,
      reviewee: revieweeId,
      rating,
      comment,
    });

    // Recalculate reviewee's aggregate rating
    const allReviews = await Review.find({ reviewee: revieweeId });
    const totalReviews = allReviews.length;
    const avg = totalReviews > 0
      ? Math.round((allReviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews) * 100) / 100
      : 0;

    await User.findByIdAndUpdate(revieweeId, {
      averageRating: avg,
      totalReviews,
    });

    const populated = await review.populate([
      { path: 'reviewer', select: 'name avatarUrl' },
      { path: 'reviewee', select: 'name avatarUrl averageRating totalReviews' },
    ]);

    await createAndEmitNotification(req.app, {
      recipient: revieweeId,
      actor: req.user._id,
      type: 'new_review',
      title: `New ${rating}-Star Review`,
      body: `${req.user.name} left a review for your "${session.skillTopic}" session.`,
      link: '/sessions',
    });

    res.status(201).json({ review: populated });
  } catch (err) {
    next(err);
  }
});

// GET /api/reviews/user/:userId - Get reviews received by a user
router.get('/user/:userId', authenticate, async (req, res, next) => {
  try {
    const reviews = await Review.find({ reviewee: req.params.userId })
      .populate('reviewer', 'name avatarUrl')
      .populate('session', 'skillTopic durationHours completedAt')
      .sort({ createdAt: -1 });

    res.json({ reviews });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

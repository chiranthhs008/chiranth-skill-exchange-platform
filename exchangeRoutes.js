const express = require('express');
const ExchangeRequest = require('../models/ExchangeRequest');
const User = require('../models/User');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { createExchangeSchema, updateExchangeStatusSchema } = require('../validators/schemas');
const { createAndEmitNotification } = require('../utils/notify');

const router = express.Router();

// POST /api/exchanges - Create a skill exchange request
router.post('/', authenticate, validate(createExchangeSchema), async (req, res, next) => {
  try {
    const { recipientId, offeredSkill, requestedSkill, message } = req.body;

    if (String(recipientId) === String(req.user._id)) {
      return res.status(400).json({ message: 'You cannot send an exchange request to yourself.' });
    }

    const recipient = await User.findById(recipientId);
    if (!recipient) {
      return res.status(404).json({ message: 'Recipient user not found.' });
    }

    const existingPending = await ExchangeRequest.findOne({
      requester: req.user._id,
      recipient: recipientId,
      status: 'pending',
    });
    if (existingPending) {
      return res.status(409).json({ message: 'You already have a pending exchange request with this user.' });
    }

    const exchange = await ExchangeRequest.create({
      requester: req.user._id,
      recipient: recipientId,
      offeredSkill,
      requestedSkill,
      message,
    });

    const populated = await exchange.populate([
      { path: 'requester', select: 'name avatarUrl averageRating skillsOffered' },
      { path: 'recipient', select: 'name avatarUrl averageRating skillsOffered' },
    ]);

    await createAndEmitNotification(req.app, {
      recipient: recipientId,
      actor: req.user._id,
      type: 'exchange_request',
      title: 'New Skill Exchange Request',
      body: `${req.user.name} offered ${offeredSkill} in exchange for ${requestedSkill}.`,
      link: '/exchanges',
    });

    res.status(201).json({ exchange: populated });
  } catch (err) {
    next(err);
  }
});

// GET /api/exchanges - List incoming and outgoing exchange requests
router.get('/', authenticate, async (req, res, next) => {
  try {
    const { status } = req.query;
    const query = {
      $or: [{ requester: req.user._id }, { recipient: req.user._id }],
    };
    if (status && status !== 'all') {
      query.status = status;
    }

    const exchanges = await ExchangeRequest.find(query)
      .populate('requester', 'name email avatarUrl averageRating isOnline skillsOffered')
      .populate('recipient', 'name email avatarUrl averageRating isOnline skillsOffered')
      .sort({ createdAt: -1 });

    res.json({ exchanges });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/exchanges/:id/status - Accept, decline, or cancel an exchange request
router.patch('/:id/status', authenticate, validate(updateExchangeStatusSchema), async (req, res, next) => {
  try {
    const exchange = await ExchangeRequest.findById(req.params.id);
    if (!exchange) {
      return res.status(404).json({ message: 'Exchange request not found.' });
    }

    const { status } = req.body;
    const userId = String(req.user._id);
    const isRequester = String(exchange.requester) === userId;
    const isRecipient = String(exchange.recipient) === userId;

    if (!isRequester && !isRecipient) {
      return res.status(403).json({ message: 'Not authorized to modify this exchange request.' });
    }

    if (exchange.status !== 'pending') {
      return res.status(400).json({ message: `Exchange request is already ${exchange.status}.` });
    }

    if (status === 'cancelled' && !isRequester) {
      return res.status(403).json({ message: 'Only the requester can cancel a pending request.' });
    }

    if ((status === 'accepted' || status === 'declined') && !isRecipient) {
      return res.status(403).json({ message: 'Only the recipient can accept or decline a request.' });
    }

    exchange.status = status;
    exchange.respondedAt = new Date();
    await exchange.save();

    const populated = await exchange.populate([
      { path: 'requester', select: 'name avatarUrl averageRating' },
      { path: 'recipient', select: 'name avatarUrl averageRating' },
    ]);

    if (status === 'accepted' || status === 'declined') {
      await createAndEmitNotification(req.app, {
        recipient: exchange.requester,
        actor: req.user._id,
        type: status === 'accepted' ? 'exchange_accepted' : 'exchange_declined',
        title: `Exchange Request ${status === 'accepted' ? 'Accepted' : 'Declined'}`,
        body: `${req.user.name} ${status} your request to exchange ${exchange.offeredSkill} for ${exchange.requestedSkill}.`,
        link: status === 'accepted' ? '/chat' : '/exchanges',
      });
    }

    res.json({ exchange: populated });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

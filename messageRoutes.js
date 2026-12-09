const express = require('express');
const mongoose = require('mongoose');
const Message = require('../models/Message');
const User = require('../models/User');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { sendMessageSchema } = require('../validators/schemas');
const { createAndEmitNotification } = require('../utils/notify');

const router = express.Router();

// GET /api/messages/conversations - Distinct chat partners with latest message
router.get('/conversations', authenticate, async (req, res, next) => {
  try {
    const userId = new mongoose.Types.ObjectId(req.user._id);
    const messages = await Message.find({
      $or: [{ sender: userId }, { recipient: userId }],
    })
      .sort({ createdAt: -1 })
      .populate('sender', 'name avatarUrl isOnline')
      .populate('recipient', 'name avatarUrl isOnline');

    const map = new Map();
    for (const msg of messages) {
      const isSender = String(msg.sender._id) === String(userId);
      const partner = isSender ? msg.recipient : msg.sender;
      const partnerId = String(partner._id);

      if (!map.has(partnerId)) {
        map.set(partnerId, {
          partner,
          lastMessage: msg,
          unreadCount: !isSender && !msg.read ? 1 : 0,
        });
      } else if (!isSender && !msg.read) {
        map.get(partnerId).unreadCount += 1;
      }
    }

    res.json({ conversations: Array.from(map.values()) });
  } catch (err) {
    next(err);
  }
});

// GET /api/messages/:partnerId - Fetch conversation history with a peer
router.get('/:partnerId', authenticate, async (req, res, next) => {
  try {
    const { partnerId } = req.params;
    const myId = req.user._id;

    const partner = await User.findById(partnerId).select('name avatarUrl isOnline skillsOffered');
    if (!partner) {
      return res.status(404).json({ message: 'Chat partner not found.' });
    }

    await Message.updateMany(
      { sender: partnerId, recipient: myId, read: false },
      { $set: { read: true } }
    );

    const messages = await Message.find({
      $or: [
        { sender: myId, recipient: partnerId },
        { sender: partnerId, recipient: myId },
      ],
    })
      .sort({ createdAt: 1 })
      .limit(200);

    res.json({ partner, messages });
  } catch (err) {
    next(err);
  }
});

// POST /api/messages - Send a message (persists + pushes via Socket.io)
router.post('/', authenticate, validate(sendMessageSchema), async (req, res, next) => {
  try {
    const { recipientId, content } = req.body;

    if (String(recipientId) === String(req.user._id)) {
      return res.status(400).json({ message: 'You cannot message yourself.' });
    }

    const recipient = await User.findById(recipientId);
    if (!recipient) {
      return res.status(404).json({ message: 'Recipient not found.' });
    }

    const message = await Message.create({
      sender: req.user._id,
      recipient: recipientId,
      content,
    });

    const populated = await message.populate([
      { path: 'sender', select: 'name avatarUrl' },
      { path: 'recipient', select: 'name avatarUrl' },
    ]);

    const io = req.app.get('io');
    const onlineUsers = req.app.get('onlineUsers');
    if (io && onlineUsers) {
      const recipientSockets = onlineUsers.get(String(recipientId));
      if (recipientSockets) {
        for (const sid of recipientSockets) {
          io.to(sid).emit('new_message', populated);
        }
      }
    }

    await createAndEmitNotification(req.app, {
      recipient: recipientId,
      actor: req.user._id,
      type: 'new_message',
      title: `New message from ${req.user.name}`,
      body: content.length > 80 ? `${content.slice(0, 77)}...` : content,
      link: `/chat?partner=${req.user._id}`,
    });

    res.status(201).json({ message: populated });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

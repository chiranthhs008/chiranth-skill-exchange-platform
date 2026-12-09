const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const { getJwtSecret } = require('../middleware/auth');

function initSocket(io, app) {
  const onlineUsers = new Map(); // userId -> Set<socketId>
  app.set('io', io);
  app.set('onlineUsers', onlineUsers);

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.replace('Bearer ', '');
      if (!token) {
        return next(new Error('Authentication error: token missing'));
      }
      const decoded = jwt.verify(token, getJwtSecret());
      const user = await User.findById(decoded.id);
      if (!user) {
        return next(new Error('Authentication error: user not found'));
      }
      socket.user = user;
      next();
    } catch (err) {
      next(new Error('Authentication error: invalid token'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = String(socket.user._id);

    if (!onlineUsers.has(userId)) {
      onlineUsers.set(userId, new Set());
    }
    onlineUsers.get(userId).add(socket.id);

    await User.findByIdAndUpdate(userId, { isOnline: true }).catch(() => {});
    io.emit('user_status', { userId, isOnline: true });

    socket.on('send_message', async ({ recipientId, content }, ack) => {
      try {
        const trimmed = (content || '').trim();
        if (!recipientId || !trimmed) {
          if (ack) ack({ ok: false, error: 'Recipient and non-empty message required' });
          return;
        }

        const msg = await Message.create({
          sender: userId,
          recipient: recipientId,
          content: trimmed,
        });

        const populated = await msg.populate([
          { path: 'sender', select: 'name avatarUrl' },
          { path: 'recipient', select: 'name avatarUrl' },
        ]);

        const recipientSockets = onlineUsers.get(String(recipientId));
        if (recipientSockets) {
          for (const sid of recipientSockets) {
            io.to(sid).emit('new_message', populated);
          }
        }

        const notification = await Notification.create({
          recipient: recipientId,
          actor: userId,
          type: 'new_message',
          title: `New message from ${socket.user.name}`,
          body: trimmed.length > 80 ? `${trimmed.slice(0, 77)}...` : trimmed,
          link: `/chat?partner=${userId}`,
        });
        const popNotif = await notification.populate('actor', 'name avatarUrl');
        if (recipientSockets) {
          for (const sid of recipientSockets) {
            io.to(sid).emit('notification', popNotif);
          }
        }

        if (ack) ack({ ok: true, message: populated });
      } catch (err) {
        if (ack) ack({ ok: false, error: err.message });
      }
    });

    socket.on('typing', ({ recipientId, isTyping }) => {
      const recipientSockets = onlineUsers.get(String(recipientId));
      if (recipientSockets) {
        for (const sid of recipientSockets) {
          io.to(sid).emit('user_typing', { userId, isTyping: Boolean(isTyping) });
        }
      }
    });

    socket.on('disconnect', async () => {
      const sockets = onlineUsers.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          onlineUsers.delete(userId);
          await User.findByIdAndUpdate(userId, { isOnline: false }).catch(() => {});
          io.emit('user_status', { userId, isOnline: false });
        }
      }
    });
  });
}

module.exports = { initSocket };

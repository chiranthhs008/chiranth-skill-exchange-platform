require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const { connectDB } = require('./config/db');
const { createApp } = require('./app');
const { initSocket } = require('./socket/socketHandler');
const { seedIfEmpty } = require('./seed/seedData');

const PORT = process.env.PORT || 5000;

async function startServer() {
  const { isMemory } = await connectDB();

  // If running in local in-memory mode, automatically seed sample peers so demo works immediately
  if (isMemory) {
    await seedIfEmpty();
  }

  const app = createApp();
  const server = http.createServer(app);

  const io = new Server(server, {
    cors: {
      origin: (process.env.CLIENT_URL || 'http://localhost:5173').split(',').map((o) => o.trim()),
      credentials: true,
    },
  });

  initSocket(io, app);

  server.listen(PORT, () => {
    console.log(`Skill Exchange API + Socket.io server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

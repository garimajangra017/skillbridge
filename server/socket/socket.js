const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

function initializeSocket(server, clientUrl) {
  const allowedOrigins = String(clientUrl || "http://localhost:5173")
    .split(",").map((value) => value.trim()).filter(Boolean);
  const io = new Server(server, {
    cors: { origin: allowedOrigins, methods: ["GET", "POST", "PATCH"], credentials: true }
  });
  const socketsByUser = new Map();

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token || !process.env.JWT_SECRET) return next(new Error("Unauthorized"));
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (!decoded.id) return next(new Error("Unauthorized"));
      socket.userId = String(decoded.id);
      return next();
    } catch {
      return next(new Error("Invalid or expired session"));
    }
  });

  io.on("connection", async (socket) => {
    const userId = socket.userId;
    const existing = socketsByUser.get(userId) || new Set();
    const wasOffline = existing.size === 0;
    existing.add(socket.id);
    socketsByUser.set(userId, existing);
    socket.join(userId);
    if (wasOffline) {
      await User.updateOne({ _id: userId }, { $set: { lastSeen: null } }).catch(() => {});
      socket.broadcast.emit("user_online", { userId });
    }
    socket.emit("online_users", [...socketsByUser.keys()].filter((id) => id !== userId));

    socket.on("disconnect", async () => {
      const active = socketsByUser.get(userId);
      if (!active) return;
      active.delete(socket.id);
      if (active.size === 0) {
        socketsByUser.delete(userId);
        const lastSeen = new Date();
        await User.updateOne({ _id: userId }, { $set: { lastSeen } }).catch(() => {});
        socket.broadcast.emit("user_offline", { userId, lastSeen: lastSeen.toISOString() });
      }
    });
  });
  return io;
}

module.exports = { initializeSocket };

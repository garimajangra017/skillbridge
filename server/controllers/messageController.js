const mongoose = require("mongoose");
const Message = require("../models/Message");
const User = require("../models/User");

const conversationFilter = (me, other) => ({
  $or: [
    { sender: me, receiver: other },
    { sender: other, receiver: me }
  ],
  deletedFor: { $ne: me }
});

exports.getMessages = async (req, res) => {
  try {
    const otherId = req.params.userId || req.query.userId;
    if (!otherId || !mongoose.isValidObjectId(otherId)) return res.status(400).json({ message: "A valid student ID is required." });
    const messages = await Message.find(conversationFilter(req.user._id, otherId))
      .populate("sender", "name avatar").populate("receiver", "name avatar")
      .sort({ createdAt: 1 }).limit(500);
    return res.json(messages);
  } catch (error) {
    console.error("Load messages failed:", error.message);
    return res.status(500).json({ message: "Could not load messages." });
  }
};

exports.getUnreadCounts = async (req, res) => {
  try {
    const rows = await Message.aggregate([
      { $match: { receiver: new mongoose.Types.ObjectId(req.user._id), read: false, deletedFor: { $ne: new mongoose.Types.ObjectId(req.user._id) } } },
      { $group: { _id: "$sender", count: { $sum: 1 } } }
    ]);
    const counts = Object.fromEntries(rows.map(row => [String(row._id), row.count]));
    return res.json({ counts, total: rows.reduce((sum, row) => sum + row.count, 0) });
  } catch (error) {
    console.error("Unread count failed:", error.message);
    return res.status(500).json({ message: "Could not load unread message counts." });
  }
};

exports.markConversationRead = async (req, res) => {
  try {
    const otherId = req.params.userId;
    if (!mongoose.isValidObjectId(otherId)) return res.status(400).json({ message: "A valid student ID is required." });
    const result = await Message.updateMany(
      { sender: otherId, receiver: req.user._id, read: false, deletedFor: { $ne: req.user._id } },
      { $set: { read: true } }
    );
    const io = req.app.get("io");
    if (io && result.modifiedCount) io.to(String(otherId)).emit("conversation_read", { readerId: String(req.user._id) });
    return res.json({ success: true, markedRead: result.modifiedCount || 0 });
  } catch (error) {
    console.error("Mark read failed:", error.message);
    return res.status(500).json({ message: "Could not mark messages as read." });
  }
};

exports.deleteConversation = async (req, res) => {
  try {
    const otherId = req.params.userId;
    if (!mongoose.isValidObjectId(otherId)) return res.status(400).json({ message: "A valid student ID is required." });
    const result = await Message.updateMany(
      { $or: [{ sender: req.user._id, receiver: otherId }, { sender: otherId, receiver: req.user._id }] },
      { $addToSet: { deletedFor: req.user._id } }
    );
    return res.json({ success: true, deletedForCurrentUser: true, messagesHidden: result.modifiedCount || 0 });
  } catch (error) {
    console.error("Delete conversation failed:", error.message);
    return res.status(500).json({ message: "Could not delete this chat." });
  }
};

exports.sendMessage = async (req, res) => {
  try {
    const receiver = req.body.receiver || req.body.receiverId || req.body.userId;
    const text = String(req.body.text || req.body.message || "").trim();
    if (!receiver || !mongoose.isValidObjectId(receiver) || !text) return res.status(400).json({ message: "Choose a student and enter a message." });
    if (text.length > 2000) return res.status(400).json({ message: "Messages can contain up to 2,000 characters." });
    if (String(receiver) === String(req.user._id)) return res.status(400).json({ message: "You cannot message your own account." });
    const recipient = await User.findById(receiver).select("_id");
    if (!recipient) return res.status(404).json({ message: "This student account was not found." });
    const message = await Message.create({ sender: req.user._id, receiver, text });
    await message.populate("sender receiver", "name avatar");
    const io = req.app.get("io");
    if (io) io.to(String(receiver)).emit("new_message", message);
    return res.status(201).json(message);
  } catch (error) {
    console.error("Send message failed:", error.message);
    return res.status(500).json({ message: "Could not send message. Please try again." });
  }
};

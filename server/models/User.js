const mongoose = require("mongoose");

const followRequestSchema = new mongoose.Schema({
  from: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  createdAt: { type: Date, default: Date.now }
}, { _id: false });

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  bio: { type: String, default: "" }, college: { type: String, default: "" },
  university: { type: String, default: "" }, course: { type: String, default: "" }, year: { type: String, default: "" },
  skills: { type: [String], default: [] }, avatar: { type: String, default: "" }, coverImage: { type: String, default: "" },
  github: { type: String, default: "" }, linkedin: { type: String, default: "" }, portfolio: { type: String, default: "" },
  role: { type: String, default: "Student" },
  lastSeen: { type: Date, default: null },
  isPrivate: { type: Boolean, default: false },
  followers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  following: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  followRequests: { type: [followRequestSchema], default: [] },
  blockedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  resumeUrl: { type: String, default: "" },
  achievements: [{ title: String, description: String, awardedAt: { type: Date, default: Date.now } }],
  recoveryCodeHashes: { type: [String], default: [], select: false },
  recoveryCodesGeneratedAt: { type: Date, default: null },
  passwordResetToken: { type: String, default: null, select: false },
  passwordResetExpires: { type: Date, default: null, select: false }
}, { timestamps: true });

module.exports = mongoose.models.User || mongoose.model("User", userSchema);

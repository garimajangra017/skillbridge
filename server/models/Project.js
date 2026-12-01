const mongoose = require("mongoose");
const commentSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  text: { type: String, required: true, trim: true, maxlength: 1000 }
}, { timestamps: true });
const projectSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true }, description: { type: String, default: "" },
  category: { type: String, default: "General" }, technologies: { type: [String], default: [] },
  techStack: { type: [String], default: [] }, image: { type: String, default: "" },
  github: { type: String, default: "" }, liveDemo: { type: String, default: "" },
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  likes: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  bookmarks: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  comments: { type: [commentSchema], default: [] }
}, { timestamps: true });
module.exports = mongoose.models.Project || mongoose.model("Project", projectSchema);

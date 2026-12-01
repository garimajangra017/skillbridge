const mongoose = require("mongoose");
const storySchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  mediaUrl: { type: String, required: true },
  caption: { type: String, default: "", maxlength: 300 },
  expiresAt: { type: Date, required: true, index: { expires: 0 } }
}, { timestamps: true });
module.exports = mongoose.models.Story || mongoose.model("Story", storySchema);

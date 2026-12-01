const User = require("../models/User");
const Project = require("../models/Project");

const formatUser = (user, includeEmail = false) => ({
  _id: user._id, id: user._id, name: user.name, ...(includeEmail ? { email: user.email } : {}),
  bio: user.bio, college: user.college || user.university || "", university: user.university || "", course: user.course || "", year: user.year || "", skills: user.skills || [], avatar: user.avatar,
  github: user.github, linkedin: user.linkedin, role: user.role,
  createdAt: user.createdAt
});

exports.getUsers = async (req, res) => {
  try {
    const users = await User.find({ _id: { $ne: req.user?._id } }).select("name bio skills avatar github linkedin role createdAt college university course year").sort({ createdAt: -1 }).limit(100);
    res.json(users.map(formatUser));
  } catch (error) { res.status(500).json({ message: "Could not load students" }); }
};

exports.getUserById = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select("name bio skills avatar coverImage github linkedin portfolio role createdAt college university course year isPrivate followers blockedUsers");
    if (!user) return res.status(404).json({ message: "Student not found" });
    const viewerId = req.user?._id;
    const isSelf = viewerId && String(viewerId) === String(user._id);
    const isFollower = viewerId && user.followers.some(id => String(id) === String(viewerId));
    const isBlocked = viewerId && user.blockedUsers.some(id => String(id) === String(viewerId));
    if (isBlocked) return res.status(403).json({ message: "This profile is unavailable." });
    if (user.isPrivate && !isSelf && !isFollower) return res.json({ user: { _id: user._id, name: user.name, avatar: user.avatar, college: user.college || user.university, isPrivate: true }, projects: [], private: true });
    const projects = await Project.find({ owner: user._id }).populate("owner", "name avatar").sort({ createdAt: -1 });
    res.json({ user: formatUser(user), projects, private: false });
  } catch (error) { res.status(400).json({ message: "Could not load student profile" }); }
};

exports.getMyProfile = (req, res) => res.json({ user: formatUser(req.user, true) });

exports.updateMyProfile = async (req, res) => {
  try {
    const allowed = ["name", "bio", "skills", "avatar", "coverImage", "github", "linkedin", "portfolio", "resumeUrl", "college", "university", "course", "year"];
    const updates = {};
    for (const key of allowed) if (req.body[key] !== undefined) updates[key] = req.body[key];
    if (typeof updates.name === "string") {
      updates.name = updates.name.trim();
      if (!updates.name) return res.status(400).json({ message: "Name is required" });
    }
    if (typeof updates.skills === "string") updates.skills = updates.skills.split(",").map(s => s.trim()).filter(Boolean);
    if (updates.skills !== undefined && !Array.isArray(updates.skills)) return res.status(400).json({ message: "Skills must be a list" });
    const user = await User.findByIdAndUpdate(req.user._id, { $set: updates }, { new: true, runValidators: true });
    res.json({ message: "Profile updated successfully", user: formatUser(user) });
  } catch (error) { res.status(500).json({ message: "Could not update profile" }); }
};

exports.deleteUser = async (req, res) => {
  try {
    if (req.params.id === req.user._id.toString()) return res.status(400).json({ message: "You cannot delete your own account from this page" });
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) return res.status(404).json({ message: "Student not found" });
    await Project.deleteMany({ owner: user._id });
    res.json({ message: "Student and their projects deleted" });
  } catch (error) { res.status(400).json({ message: "Could not delete student" }); }
};

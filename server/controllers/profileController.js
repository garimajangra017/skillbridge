const User = require("../models/User");

const publicProfileFields = "name college university course year bio skills avatar coverImage github linkedin portfolio isPrivate followers following blockedUsers resumeUrl achievements lastSeen createdAt";

exports.getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select(publicProfileFields);
    if (!user) return res.status(404).json({ success: false, message: "Student profile not found." });
    const isSelf = String(req.user._id) === String(user._id);
    const isFollower = (user.followers || []).some(id => String(id) === String(req.user._id));
    const isBlocked = (user.blockedUsers || []).some(id => String(id) === String(req.user._id));
    if (isBlocked) return res.status(403).json({ success: false, message: "This profile is unavailable." });
    if (user.isPrivate && !isSelf && !isFollower) {
      return res.json({ success: true, private: true, user: { _id: user._id, name: user.name, avatar: user.avatar, college: user.college || user.university, course: user.course, isPrivate: true, followersCount: user.followers.length } });
    }
    const safeProfile = user.toObject();
    delete safeProfile.blockedUsers; delete safeProfile.followers; delete safeProfile.following;
    delete safeProfile.followRequests;
    return res.json({ success: true, private: false, user: safeProfile });
  } catch (error) {
    return res.status(400).json({ success: false, message: "Could not load profile." });
  }
};

exports.updateProfile = async (req, res) => {
  try {
    const allowed = ["name", "bio", "skills", "college", "university", "course", "year", "avatar", "github", "linkedin", "coverImage", "portfolio", "resumeUrl"];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    }
    if (typeof updates.name === "string") {
      updates.name = updates.name.trim();
      if (!updates.name) return res.status(400).json({ success: false, message: "Name cannot be empty." });
    }
    for (const key of ["bio", "college", "university", "course", "year", "avatar", "coverImage", "github", "linkedin", "portfolio", "resumeUrl"]) {
      if (updates[key] !== undefined) updates[key] = String(updates[key]).trim().slice(0, key === "bio" ? 500 : (key === "avatar" || key === "coverImage" ? 3_000_000 : 2000));
    }
    if (updates.skills !== undefined) {
      if (!Array.isArray(updates.skills)) return res.status(400).json({ success: false, message: "Skills must be a list." });
      updates.skills = updates.skills.filter(x => typeof x === "string").map(x => x.trim().slice(0, 40)).filter(Boolean).slice(0, 30);
    }
    const user = await User.findByIdAndUpdate(req.user._id, { $set: updates }, { new: true, runValidators: true }).select(publicProfileFields + " email");
    if (!user) return res.status(404).json({ success: false, message: "Account not found." });
    return res.json({ success: true, message: "Profile updated successfully.", user });
  } catch (error) {
    console.error("Profile update failed:", error.message);
    return res.status(500).json({ success: false, message: "Could not update your profile. Please try again." });
  }
};

exports.searchStudents = async (req, res) => {
  try {
    const search = String(req.query.search || req.query.q || "").trim().slice(0, 80);
    const filter = { _id: { $ne: req.user._id } };
    if (search) {
      const safe = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { name: { $regex: safe, $options: "i" } },
        { college: { $regex: safe, $options: "i" } },
        { university: { $regex: safe, $options: "i" } },
        { course: { $regex: safe, $options: "i" } },
        { skills: { $regex: safe, $options: "i" } },
        { bio: { $regex: safe, $options: "i" } }
      ];
    }
    const students = await User.find(filter)
      .select("name college university course year bio skills avatar github linkedin isPrivate followers blockedUsers lastSeen createdAt")
      .sort({ createdAt: -1 }).limit(60).lean();
    const me = await User.findById(req.user._id).select("following");
    const myFollowing = new Set((me?.following || []).map(id => String(id)));
    const myPending = await User.find({ "followRequests.from": req.user._id }).select("_id").lean();
    const pendingTo = new Set(myPending.map(item => String(item._id)));
    const safeStudents = students.filter(student => !student.blockedUsers?.some(id => String(id) === String(req.user._id))).map(student => {
      const canSeeDetails = !student.isPrivate || student.followers?.some(id => String(id) === String(req.user._id));
      const followStatus = myFollowing.has(String(student._id)) ? "following" : pendingTo.has(String(student._id)) ? "requested" : "not-following";
      if (canSeeDetails) return { ...student, followStatus, blockedUsers: undefined, followers: undefined };
      return { _id: student._id, name: student.name, avatar: student.avatar, college: student.college || student.university, course: student.course, isPrivate: true, followersCount: student.followers?.length || 0, followStatus };
    });
    return res.json({ success: true, students: safeStudents });
  } catch (error) {
    console.error("Student search failed:", error.message);
    return res.status(500).json({ success: false, message: "Could not find students." });
  }
};

const User = require("../models/User");
const Notification = require("../models/Notification");
const Story = require("../models/Story");
const Report = require("../models/Report");

const safeUser = (u) => ({ _id: u._id, name: u.name, avatar: u.avatar, college: u.college || u.university, course: u.course, year: u.year, skills: u.skills, bio: u.bio });

exports.setPrivacy = async (req, res) => {
  const isPrivate = Boolean(req.body.isPrivate);
  const user = await User.findByIdAndUpdate(req.user._id, { isPrivate }, { new: true }).select("isPrivate");
  res.json({ success: true, isPrivate: user.isPrivate });
};

exports.follow = async (req, res) => {
  try {
    if (String(req.user._id) === req.params.id) return res.status(400).json({ message: "You cannot follow yourself." });
    const target = await User.findById(req.params.id);
    if (!target) return res.status(404).json({ message: "Student not found." });
    if (target.blockedUsers.some(id => String(id) === String(req.user._id))) return res.status(403).json({ message: "You cannot follow this account." });
    const alreadyFollowing = target.followers.some(id => String(id) === String(req.user._id));
    if (alreadyFollowing) return res.json({ status: "following", message: "Already following." });
    const pending = target.followRequests.some(r => String(r.from) === String(req.user._id));
    if (pending) return res.json({ status: "requested", message: "Follow request already sent." });
    if (target.isPrivate) {
      target.followRequests.push({ from: req.user._id }); await target.save();
      await Notification.create({ user: target._id, type: "follow-request", message: `${req.user.name} requested to follow you.`, link: "Notifications" });
      return res.status(202).json({ status: "requested", message: "Follow request sent." });
    }
    target.followers.addToSet(req.user._id); await target.save();
    await User.findByIdAndUpdate(req.user._id, { $addToSet: { following: target._id } });
    await Notification.create({ user: target._id, type: "new-follower", message: `${req.user.name} started following you.`, link: "My Profile" });
    return res.json({ status: "following", message: "You are now following this student." });
  } catch (e) { res.status(500).json({ message: "Could not follow this student." }); }
};

exports.requests = async (req, res) => {
  const me = await User.findById(req.user._id).populate("followRequests.from", "name avatar college course skills");
  res.json((me.followRequests || []).map(r => ({ from: safeUser(r.from), createdAt: r.createdAt })));
};

exports.respondRequest = async (req, res) => {
  try {
    const { action } = req.body;
    if (!["approve", "reject"].includes(action)) return res.status(400).json({ message: "Action must be approve or reject." });
    const me = await User.findById(req.user._id);
    const request = me.followRequests.find(r => String(r.from) === req.params.id);
    if (!request) return res.status(404).json({ message: "Follow request not found." });
    me.followRequests = me.followRequests.filter(r => String(r.from) !== req.params.id);
    if (action === "approve") me.followers.addToSet(request.from);
    await me.save();
    if (action === "approve") await User.findByIdAndUpdate(request.from, { $addToSet: { following: me._id } });
    await Notification.create({ user: request.from, type: "follow-response", message: action === "approve" ? `${me.name} accepted your follow request.` : `${me.name} declined your follow request.`, link: "Explore" });
    res.json({ success: true, action });
  } catch (e) { res.status(500).json({ message: "Could not update follow request." }); }
};

exports.block = async (req, res) => {
  try {
    const targetId = req.params.id;
    await User.findByIdAndUpdate(req.user._id, { $addToSet: { blockedUsers: targetId }, $pull: { following: targetId, followers: targetId } });
    await User.findByIdAndUpdate(targetId, { $pull: { following: req.user._id, followers: req.user._id, followRequests: { from: req.user._id } } });
    res.json({ success: true, message: "Account blocked." });
  } catch (e) { res.status(400).json({ message: "Could not block account." }); }
};

exports.report = async (req, res) => {
  const reason = String(req.body.reason || "").trim().slice(0, 500);
  if (!reason) return res.status(400).json({ message: "Please provide a reason." });
  if (String(req.params.id) === String(req.user._id)) return res.status(400).json({ message: "You cannot report your own account." });
  const target = await User.findById(req.params.id).select("_id");
  if (!target) return res.status(404).json({ message: "Account not found." });
  await Report.create({ reporter: req.user._id, reportedUser: target._id, reason });
  res.status(202).json({ success: true, message: "Report submitted for review." });
};

exports.createStory = async (req, res) => {
  const mediaUrl = String(req.body.mediaUrl || "").trim();
  if (!(/^https:\/\//i.test(mediaUrl) || /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(mediaUrl))) return res.status(400).json({ message: "Please provide an image upload or secure https image URL." });
  if (mediaUrl.length > 3_000_000) return res.status(413).json({ message: "Story image must be smaller than 2 MB." });
  const story = await Story.create({ user: req.user._id, mediaUrl, caption: String(req.body.caption || "").slice(0, 300), expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) });
  res.status(201).json({ story });
};
exports.getStories = async (req, res) => {
  const me = await User.findById(req.user._id).select("following");
  const visible = [req.user._id, ...(me.following || [])];
  const stories = await Story.find({ user: { $in: visible }, expiresAt: { $gt: new Date() } }).populate("user", "name avatar").sort({ createdAt: -1 }).lean();
  res.json(stories);
};


exports.connections = async (req, res) => {
  try {
    const type = req.params.type;
    if (!["followers", "following"].includes(type)) return res.status(400).json({ message: "Connection type must be followers or following." });
    const me = await User.findById(req.user._id).select(type).populate(type, "name avatar college university course year skills");
    const list = (me?.[type] || []).map(safeUser);
    return res.json({ success: true, type, count: list.length, users: list });
  } catch (error) {
    return res.status(500).json({ message: "Could not load your connections." });
  }
};

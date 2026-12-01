const Project = require("../models/Project");
const User = require("../models/User");

exports.getProjects = async (req, res) => {
  try {
    const visibleUsers = await User.find({ $or: [ { isPrivate: false }, { _id: req.user._id }, { followers: req.user._id } ] }).select("_id");
    const visibleIds = visibleUsers.map(item => item._id);
    const projects = await Project.find({ owner: { $in: visibleIds } }).populate("owner", "name avatar").populate("comments.user", "name avatar").sort({ createdAt: -1 });
    res.json(projects);
  } catch (error) { res.status(500).json({ message: "Could not load projects" }); }
};

exports.getProject = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id).populate("owner", "name avatar").populate("comments.user", "name avatar");
    if (!project) return res.status(404).json({ message: "Project not found" });
    const ownerPrivacy = await User.findById(project.owner._id).select("isPrivate followers blockedUsers");
    if (ownerPrivacy.blockedUsers?.some(id => String(id) === String(req.user._id))) return res.status(403).json({ message: "This project is unavailable." });
    const canView = !ownerPrivacy.isPrivate || String(project.owner._id) === String(req.user._id) || ownerPrivacy.followers?.some(id => String(id) === String(req.user._id));
    if (!canView) return res.status(403).json({ message: "Follow this student to view their projects." });
    res.json(project);
  } catch (error) { res.status(400).json({ message: "Invalid project ID" }); }
};

exports.createProject = async (req, res) => {
  try {
    const { title, description, category, technologies, techStack, image, github, liveDemo } = req.body;
    if (!title) return res.status(400).json({ message: "Project title is required" });
    const stack = technologies || techStack || [];
    const project = await Project.create({
      title, description, category, technologies: Array.isArray(stack) ? stack : String(stack).split(",").map(s => s.trim()).filter(Boolean),
      techStack: Array.isArray(stack) ? stack : String(stack).split(",").map(s => s.trim()).filter(Boolean),
      image, github, liveDemo, owner: req.user._id
    });
    await project.populate("owner", "name avatar");
    res.status(201).json({ message: "Project created successfully", project });
  } catch (error) { res.status(500).json({ message: error.message || "Could not create project" }); }
};

exports.updateProject = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ message: "Project not found" });
    if (String(project.owner) !== String(req.user._id)) return res.status(403).json({ message: "You can only edit your own projects." });
    const { title, description, category, technologies, techStack, image, github, liveDemo } = req.body;
    if (title !== undefined) project.title = String(title).trim();
    if (description !== undefined) project.description = String(description);
    if (category !== undefined) project.category = String(category);
    if (image !== undefined) project.image = String(image);
    if (github !== undefined) project.github = String(github);
    if (liveDemo !== undefined) project.liveDemo = String(liveDemo);
    if (technologies !== undefined || techStack !== undefined) {
      const stack = technologies !== undefined ? technologies : techStack;
      const normalized = Array.isArray(stack) ? stack : String(stack || "").split(",");
      project.technologies = normalized.map((item) => String(item).trim()).filter(Boolean);
      project.techStack = [...project.technologies];
    }
    await project.save();
    await project.populate("owner", "name avatar");
    res.json({ message: "Project updated", project });
  } catch (error) { res.status(400).json({ message: "Could not update project" }); }
};

exports.deleteProject = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ message: "Project not found" });
    if (String(project.owner) !== String(req.user._id)) return res.status(403).json({ message: "Not authorized" });
    await project.deleteOne();
    res.json({ message: "Project deleted" });
  } catch (error) { res.status(400).json({ message: "Could not delete project" }); }
};

exports.likeProject = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ message: "Project not found" });
    const liked = project.likes.some(id => String(id) === String(req.user._id));
    if (liked) project.likes.pull(req.user._id); else project.likes.push(req.user._id);
    await project.save();
    res.json({ likes: project.likes.length, liked: !liked });
  } catch (error) { res.status(400).json({ message: "Could not update like" }); }
};


exports.bookmarkProject = async (req, res) => {
  try {
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ message: "Project not found" });
    const exists = project.bookmarks.some(id => String(id) === String(req.user._id));
    if (exists) project.bookmarks.pull(req.user._id); else project.bookmarks.addToSet(req.user._id);
    await project.save();
    res.json({ bookmarked: !exists, bookmarks: project.bookmarks.length });
  } catch (e) { res.status(400).json({ message: "Could not update bookmark" }); }
};

exports.addComment = async (req, res) => {
  try {
    const text = String(req.body.text || "").trim();
    if (!text || text.length > 1000) return res.status(400).json({ message: "Comment must be between 1 and 1000 characters." });
    const project = await Project.findById(req.params.id);
    if (!project) return res.status(404).json({ message: "Project not found" });
    project.comments.push({ user: req.user._id, text });
    await project.save();
    await project.populate("comments.user", "name avatar");
    res.status(201).json({ comment: project.comments[project.comments.length - 1] });
  } catch (e) { res.status(400).json({ message: "Could not add comment" }); }
};

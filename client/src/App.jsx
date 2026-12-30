
import { useEffect, useState } from "react";
import Messages from "./pages/Messages.jsx";
import WorkspaceDashboard from "./pages/WorkspaceDashboard.jsx";
import coverImage from "./assets/skillbridge-cover.png";
import "./App.css";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";

const API = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

function readSavedUser() {
  try {
    return JSON.parse(localStorage.getItem("skillbridge_user") || "null");
  } catch {
    return null;
  }
}

async function request(path, options = {}) {
  const token = localStorage.getItem("skillbridge_token");
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.message || data.error || "Something went wrong."
    );
  }

  return data;
}

function getUserName(user) {
  return user?.name || user?.fullName || user?.username || "Student";
}

function getProjectOwner(project) {
  if (typeof project?.owner === "string") return project.owner;

  return (
    project?.owner?.name ||
    project?.user?.name ||
    project?.createdBy?.name ||
    "SkillBridge Student"
  );
}

function App() {
  const initialResetToken = new URLSearchParams(window.location.search).get("resetToken");
  const [user, setUser] = useState(() => initialResetToken ? null : readSavedUser());
  const [page, setPage] = useState(() => initialResetToken ? "Home" : (readSavedUser() ? "Dashboard" : "Home"));
  const [authMode, setAuthMode] = useState(initialResetToken ? "reset" : "login");
  const [resetToken, setResetToken] = useState(initialResetToken || "");
  const [resetPassword, setResetPassword] = useState("");
  const [confirmResetPassword, setConfirmResetPassword] = useState("");
  const [recoveryCodeInput, setRecoveryCodeInput] = useState("");
  const [authForm, setAuthForm] = useState({
    name: "",
    email: "",
    password: "",
  });

  const [projects, setProjects] = useState([]);
  const [students, setStudents] = useState([]);
  const [chatTargetId, setChatTargetId] = useState("");
  const [chatTargetStudent, setChatTargetStudent] = useState(null);

  const [profile, setProfile] = useState({
    name: "",
    bio: "",
    skills: "",
    college: "",
    github: "",
    linkedin: "",
    avatar: "",
    coverImage: "",
    portfolio: "",
    resumeUrl: "",
  });

  const [selectedStudent, setSelectedStudent] = useState(null);
  const [selectedStudentProjects, setSelectedStudentProjects] = useState([]);
  const [followRequests, setFollowRequests] = useState([]);
  const [connections, setConnections] = useState([]);
  const [connectionType, setConnectionType] = useState("followers");
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [stories, setStories] = useState([]);
  const [storyUrl, setStoryUrl] = useState("");
  const [storyCaption, setStoryCaption] = useState("");
  const [storyFile, setStoryFile] = useState("");
  const [commentText, setCommentText] = useState("");
  const [profilePrivate, setProfilePrivate] = useState(Boolean(user?.isPrivate));

  const [projectForm, setProjectForm] = useState({
    title: "",
    description: "",
    category: "Web Development",
    techStack: "",
    github: "",
    liveDemo: "",
  });

  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [selectedProject, setSelectedProject] = useState(null);
  const [editingProjectId, setEditingProjectId] = useState(null);

  useEffect(() => {
    if (!user) return;

    setProfile({
      name: user.name || user.fullName || "",
      bio: user.bio || "",
      skills: Array.isArray(user.skills)
        ? user.skills.join(", ")
        : user.skills || "",
      college: user.college || user.university || "",
      github: user.github || "",
      linkedin: user.linkedin || "",
      avatar: user.avatar || "",
      coverImage: user.coverImage || "",
      portfolio: user.portfolio || "",
      resumeUrl: user.resumeUrl || "",
    });
    setProfilePrivate(Boolean(user.isPrivate));

    loadProjects();
    loadStudents();
  }, [user]);

  useEffect(() => {
    if (!user) return;
    if (page === "Follow Requests") loadFollowRequests();
    if (page === "Followers" || page === "Following") loadConnections(page.toLowerCase());
    if (page === "Stories") loadStories();
  }, [page, user]);

  useEffect(() => {
    if (!user || page !== "Explore") return;
    const timer = window.setTimeout(() => loadStudents(search.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [search, page, user]);

  async function loadProjects() {
    try {
      const data = await request("/projects");
      const list = Array.isArray(data)
        ? data
        : data.projects || data.data || [];

      setProjects(list);
    } catch (error) {
      setProjects([]);
      showNotice(error.message || "Could not load projects.");
    }
  }

  async function loadStudents(query = "") {
    try {
      const data = await request(`/profile/students${query ? `?search=${encodeURIComponent(query)}` : ""}`);
      const list = Array.isArray(data)
        ? data
        : data.students || data.data || [];
      setStudents(list);
    } catch (error) {
      setStudents([]);
      showNotice(error.message || "Could not load students.");
    }
  }

  function showNotice(message) {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 3500);
  }

  function navigate(nextPage) {
    setPage(nextPage);
    setSearch("");
    setSelectedProject(null);
  }

  async function handleForgotPassword(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const data = await request("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: authForm.email }),
      });
      showNotice(data.message || "If an account exists, a reset link has been sent.");
      setAuthMode("login");
    } catch (error) {
      showNotice(error.message || "Could not send the reset link.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRecoveryPasswordReset(event) {
    event.preventDefault();
    if (resetPassword.length < 8 || resetPassword !== confirmResetPassword) return showNotice("Enter matching passwords with at least 8 characters.");
    setBusy(true);
    try {
      const data = await request("/auth/reset-with-recovery-code", { method: "POST", body: JSON.stringify({ email: authForm.email, code: recoveryCodeInput, password: resetPassword }) });
      setAuthMode("login"); setRecoveryCodeInput(""); setResetPassword(""); setConfirmResetPassword("");
      showNotice(data.message || "Password reset. Please sign in.");
    } catch (error) { showNotice(error.message || "Could not verify recovery code."); }
    finally { setBusy(false); }
  }

  async function handleResetPassword(event) {
    event.preventDefault();
    if (resetPassword.length < 8) {
      showNotice("New password must be at least 8 characters long.");
      return;
    }
    if (resetPassword !== confirmResetPassword) {
      showNotice("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const data = await request("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token: resetToken, password: resetPassword }),
      });
      window.history.replaceState({}, document.title, window.location.pathname);
      setResetToken("");
      setResetPassword("");
      setConfirmResetPassword("");
      setAuthMode("login");
      showNotice(data.message || "Password updated successfully. Please sign in.");
    } catch (error) {
      showNotice(error.message || "Could not reset your password.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAuth(event) {
    event.preventDefault();
    setBusy(true);

    try {
      const endpoint =
        authMode === "login" ? "/auth/login" : "/auth/register";

      const payload =
        authMode === "login"
          ? {
              email: authForm.email,
              password: authForm.password,
            }
          : authForm;

      const data = await request(endpoint, {
        method: "POST",
        body: JSON.stringify(payload),
      });

      const token = data.token || data.accessToken;
      const nextUser = data.user || data.data?.user || data.data;

      if (!nextUser || !token) {
        showNotice("Server response is missing the user or token.");
        return;
      }

      localStorage.setItem("skillbridge_token", token);
      localStorage.setItem("skillbridge_user", JSON.stringify(nextUser));

      setUser(nextUser);
      setPage("Dashboard");
      if (authMode === "register" && Array.isArray(data.recoveryCodes)) setRecoveryCodes(data.recoveryCodes);
      showNotice(
        authMode === "login"
          ? "Welcome back!"
          : "Account created successfully!"
      );
    } catch (error) {
      showNotice(
        error.message || "Could not connect to the backend."
      );
    } finally {
      setBusy(false);
    }
  }

  function logout() {
    localStorage.removeItem("skillbridge_token");
    localStorage.removeItem("skillbridge_user");

    setUser(null);
    setPage("Home");
    setSelectedProject(null);
    setChatTargetId("");
    setChatTargetStudent(null);

    showNotice("You have been logged out.");
  }

  function startEditProject(project) {
    setEditingProjectId(project._id);
    setProjectForm({
      title: project.title || "",
      description: project.description || "",
      category: project.category || "Web Development",
      techStack: (project.techStack || project.technologies || []).join(", "),
      github: project.github || "",
      liveDemo: project.liveDemo || "",
    });
    setSelectedProject(null);
    setPage("Edit Project");
  }

  async function deleteProject(project) {
    const confirmed = window.confirm(`Delete “${project.title}”? This action cannot be undone.`);
    if (!confirmed) return;

    setBusy(true);
    try {
      await request(`/projects/${project._id}`, { method: "DELETE" });
      setProjects((current) => current.filter((item) => item._id !== project._id));
      setSelectedProject(null);
      showNotice("Project deleted successfully.");
    } catch (error) {
      showNotice(error.message || "Could not delete project.");
    } finally {
      setBusy(false);
    }
  }

  async function createProject(event) {
    event.preventDefault();

    if (!projectForm.title.trim() || !projectForm.description.trim()) {
      showNotice("Please enter a project title and description.");
      return;
    }

    setBusy(true);
    const stack = projectForm.techStack.split(",").map((item) => item.trim()).filter(Boolean);
    const payload = { ...projectForm, techStack: stack, technologies: stack };
    const isEditing = Boolean(editingProjectId);

    try {
      const data = await request(isEditing ? `/projects/${editingProjectId}` : "/projects", {
        method: isEditing ? "PUT" : "POST",
        body: JSON.stringify(payload),
      });
      const savedProject = data.project || data.data || data;

      if (isEditing) {
        setProjects((current) => current.map((item) => item._id === editingProjectId ? savedProject : item));
      } else {
        setProjects((current) => [savedProject, ...current]);
      }

      setProjectForm({ title: "", description: "", category: "Web Development", techStack: "", github: "", liveDemo: "" });
      setEditingProjectId(null);
      setPage("Projects");
      showNotice(isEditing ? "Project updated successfully!" : "Your project has been created!");
    } catch (error) {
      showNotice(error.message || (isEditing ? "Could not update project." : "Could not create project."));
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile(event) {
    event.preventDefault();
    setBusy(true);

    const payload = {
      ...profile,
      skills: profile.skills
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean),
    };

    try {
      const data = await request("/profile", {
        method: "PUT",
        body: JSON.stringify(payload),
      });

      const updatedUser =
        data.user || data.data || { ...user, ...payload };

      const mergedUser = {
        ...user,
        ...updatedUser,
        ...payload,
      };

      localStorage.setItem(
        "skillbridge_user",
        JSON.stringify(mergedUser)
      );

      setUser(mergedUser);
      showNotice("Profile saved successfully!");
    } catch (error) {
      showNotice(
        error.message || "Could not save your profile."
      );
    } finally {
      setBusy(false);
    }
  }

  async function loadConnections(type) {
    try {
      const data = await request(`/social/connections/${type}`);
      setConnections(Array.isArray(data.users) ? data.users : []);
      setConnectionType(type);
    } catch (error) { showNotice(error.message || "Could not load connections."); }
  }
  async function regenerateRecoveryCodes() {
    const password = window.prompt("Enter your current SkillBridge password to generate 10 new recovery codes:");
    if (!password) return;
    try {
      const data = await request("/auth/recovery-codes/regenerate", { method: "POST", body: JSON.stringify({ password }) });
      setRecoveryCodes(data.recoveryCodes || []);
      showNotice("New recovery codes generated. Previous codes are invalid now.");
    } catch (error) { showNotice(error.message || "Could not generate recovery codes."); }
  }
  function downloadRecoveryCodes() {
    if (!recoveryCodes.length) return;
    const blob = new Blob([`SkillBridge Backup Recovery Codes\nSave these somewhere private. Each code works once.\n\n${recoveryCodes.join("\n")}\n`], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a"); link.href = url; link.download = "skillbridge-recovery-codes.txt"; link.click(); URL.revokeObjectURL(url);
  }
  async function loadFollowRequests() {
    try { const data = await request("/social/follow-requests"); setFollowRequests(Array.isArray(data) ? data : []); }
    catch (error) { showNotice(error.message || "Could not load follow requests."); }
  }
  async function respondToFollowRequest(id, action) {
    try { await request(`/social/follow-requests/${id}`, { method: "POST", body: JSON.stringify({ action }) }); await loadFollowRequests(); showNotice(action === "approve" ? "Follow request approved." : "Follow request declined."); }
    catch (error) { showNotice(error.message || "Could not update request."); }
  }
  async function loadStories() {
    try { const data = await request("/social/stories"); setStories(Array.isArray(data) ? data : []); }
    catch (error) { showNotice(error.message || "Could not load stories."); }
  }
  async function publishStory(event) {
    event.preventDefault();
    try { await request("/social/stories", { method: "POST", body: JSON.stringify({ mediaUrl: storyFile || storyUrl, caption: storyCaption }) }); setStoryUrl(""); setStoryFile(""); setStoryCaption(""); await loadStories(); showNotice("Your story is live for 24 hours."); }
    catch (error) { showNotice(error.message || "Could not publish story."); }
  }
  function handleStoryUpload(event) {
    const file = event.target.files?.[0]; if (!file) return;
    if (!file.type.startsWith("image/")) return showNotice("Please choose an image file.");
    if (file.size > 2 * 1024 * 1024) return showNotice("Story image must be smaller than 2 MB.");
    const reader = new FileReader(); reader.onload = () => { setStoryFile(String(reader.result || "")); setStoryUrl(""); }; reader.readAsDataURL(file);
  }
  async function toggleBookmark(project) {
    try { const data = await request(`/projects/${project._id}/bookmark`, { method: "POST" }); setProjects(items => items.map(item => item._id === project._id ? { ...item, bookmarks: data.bookmarked ? [...(item.bookmarks || []), user._id] : (item.bookmarks || []).filter(id => String(id?._id || id) !== String(user._id)) } : item)); showNotice(data.bookmarked ? "Project bookmarked." : "Bookmark removed."); }
    catch (error) { showNotice(error.message || "Could not bookmark project."); }
  }
  async function addProjectComment(event) {
    event.preventDefault(); if (!selectedProject || !commentText.trim()) return;
    try { const data = await request(`/projects/${selectedProject._id}/comments`, { method: "POST", body: JSON.stringify({ text: commentText }) }); const updated = { ...selectedProject, comments: [...(selectedProject.comments || []), data.comment] }; setSelectedProject(updated); setProjects(items => items.map(item => item._id === updated._id ? updated : item)); setCommentText(""); }
    catch (error) { showNotice(error.message || "Could not add comment."); }
  }

  async function openStudentProfile(student) {
    try {
      const id = student._id || student.id;
      const data = await request(`/users/${id}`);
      const userData = { ...(data.user || data), private: Boolean(data.private), followStatus: student.followStatus || "not-following" };
      setSelectedStudent(userData);
      setSelectedStudentProjects(data.projects || []);
    } catch (error) { showNotice(error.message || "Could not open student profile."); }
  }

  async function moderateStudent(student, action) {
    try {
      if (action === "block") {
        const confirmed = window.confirm(`Block ${student.name || "this student"}? They will no longer be able to interact with your account.`);
        if (!confirmed) return;
        await request(`/social/block/${student._id}`, { method: "POST" });
        setSelectedStudent(null); await loadStudents(search); showNotice("Account blocked.");
      } else {
        const reason = window.prompt("Why are you reporting this account?");
        if (!reason?.trim()) return;
        await request(`/social/report/${student._id}`, { method: "POST", body: JSON.stringify({ reason }) });
        showNotice("Report submitted for review.");
      }
    } catch (error) { showNotice(error.message || "Could not complete this action."); }
  }

  async function sendFollowRequest(student) {
    try {
      const data = await request(`/social/follow/${student._id}`, { method: "POST" });
      setSelectedStudent(current => ({ ...current, followStatus: data.status }));
      setStudents(current => current.map(item => item._id === student._id ? { ...item, followStatus: data.status } : item));
      showNotice(data.message || "Follow request updated.");
    } catch (error) { showNotice(error.message || "Could not send follow request."); }
  }

  async function togglePrivacy() {
    try {
      const data = await request("/social/privacy", { method: "PUT", body: JSON.stringify({ isPrivate: !profilePrivate }) });
      setProfilePrivate(Boolean(data.isPrivate));
      const updated = { ...user, isPrivate: Boolean(data.isPrivate) };
      setUser(updated); localStorage.setItem("skillbridge_user", JSON.stringify(updated));
      showNotice(data.isPrivate ? "Your account is now private." : "Your account is now public.");
    } catch (error) { showNotice(error.message || "Could not update privacy settings."); }
  }

  function handleCoverUpload(event) {
    const file = event.target.files?.[0]; if (!file) return;
    if (!file.type.startsWith("image/")) return showNotice("Please choose an image file.");
    if (file.size > 2 * 1024 * 1024) return showNotice("Cover image must be smaller than 2 MB.");
    const reader = new FileReader(); reader.onload = () => setProfile(current => ({ ...current, coverImage: String(reader.result || "") })); reader.readAsDataURL(file);
  }

  function handleAvatarUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) return showNotice("Please choose an image file.");
    if (file.size > 2 * 1024 * 1024) return showNotice("Please choose an image smaller than 2 MB.");
    const reader = new FileReader();
    reader.onload = () => setProfile(current => ({ ...current, avatar: String(reader.result || "") }));
    reader.readAsDataURL(file);
  }

  async function likeProject(project) {
    try {
      const data = await request(`/projects/${project._id}/like`, { method: "POST" });
      const currentUserId = String(user?._id || user?.id || "");
      setProjects((current) => current.map((item) => {
        if (item._id !== project._id) return item;
        const existing = Array.isArray(item.likes) ? item.likes : [];
        const nextLikes = data.liked
          ? [...existing.filter((like) => String(like?._id || like) !== currentUserId), currentUserId]
          : existing.filter((like) => String(like?._id || like) !== currentUserId);
        return { ...item, likes: nextLikes };
      }));
    } catch (error) {
      showNotice(error.message || "Could not update project like.");
    }
  }

  const filteredProjects = projects.filter((project) => {
    const stack = Array.isArray(project.techStack)
      ? project.techStack.join(" ")
      : "";

    const content =
      `${project.title || ""} ${project.description || ""} ` +
      `${project.category || ""} ${stack}`;

    return content.toLowerCase().includes(search.toLowerCase());
  });

  const mySkillSet = new Set(String(profile.skills || "").split(",").map((skill) => skill.trim().toLowerCase()).filter(Boolean));
  const filteredStudents = students
    .filter((student) => {
      const skills = Array.isArray(student.skills) ? student.skills.join(" ") : student.skills || "";
      const content = `${getUserName(student)} ${student.bio || ""} ${skills} ${student.college || student.university || ""}`;
      return content.toLowerCase().includes(search.toLowerCase());
    })
    .sort((a, b) => {
      const score = (student) => (Array.isArray(student.skills) ? student.skills : []).reduce((total, skill) => total + (mySkillSet.has(String(skill).toLowerCase()) ? 1 : 0), 0);
      return score(b) - score(a);
    });
    // Project category data for the donut chart
  const categoryCounts = projects.reduce((counts, project) => {
    const category = project.category || "Other";
    counts[category] = (counts[category] || 0) + 1;
    return counts;
  }, {});

  const categoryChartData = Object.entries(categoryCounts).map(
    ([name, value]) => ({
      name,
      value,
    })
  );

  const chartColors = [
    "#9275F5",
    "#42D6B0",
    "#FFAE80",
    "#5CA9FF",
    "#F477B8",
    "#E6C66A",
  ];

  // Count projects created on each of the last seven days
  const weeklyActivity = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));

    const nextDate = new Date(date);
    nextDate.setDate(nextDate.getDate() + 1);

    const count = projects.filter((project) => {
      if (!project.createdAt) return false;

      const createdDate = new Date(project.createdAt);

      return (
        !Number.isNaN(createdDate.getTime()) &&
        createdDate >= date &&
        createdDate < nextDate
      );
    }).length;

    return {
      day: date.toLocaleDateString("en-US", { weekday: "short" }),
      projects: count,
    };
  });

  const hasWeeklyActivity = weeklyActivity.some(
    (item) => item.projects > 0
  );

  const navItems = [
    { name: "Dashboard", icon: "◫" },
    { name: "Explore", icon: "⌕" },
    { name: "Projects", icon: "▧" },
    { name: "Messages", icon: "✉" },
    { name: "My Profile", icon: "◎" },
    { name: "Follow Requests", icon: "♧" },
    { name: "Followers", icon: "♙" },
    { name: "Following", icon: "♧" },
    { name: "Stories", icon: "◉" },
    { name: "Account Security", icon: "⌑" },
  ];

  function ProjectCard({ project }) {
    const stack = Array.isArray(project.techStack)
      ? project.techStack
      : [];

    const likeCount = Array.isArray(project.likes)
      ? project.likes.length
      : 0;
    const projectOwnerId = String(project.owner?._id || project.owner || project.user?._id || project.createdBy?._id || "");
    const currentUserId = String(user?._id || user?.id || "");
    const isOwner = Boolean(currentUserId && projectOwnerId === currentUserId);

    return (
      <article className="project-card">
        <div className="project-card-top">
          <span className="project-icon">✳</span>
          <span className="category-pill">
            {project.category || "Student Project"}
          </span>
        </div>

        <h3>{project.title}</h3>
        <p>{project.description || "No description added yet."}</p>

        <div className="tech-list">
          {stack.length ? (
            stack.map((tech, index) => (
              <span key={`${tech}-${index}`}>{tech}</span>
            ))
          ) : (
            <span>New idea</span>
          )}
        </div>

        <div className="project-links" style={{ display: "flex", gap: 12, marginTop: 10 }}>
          {project.github && <a href={project.github} target="_blank" rel="noreferrer">GitHub ↗</a>}
          {project.liveDemo && <a href={project.liveDemo} target="_blank" rel="noreferrer">Live demo ↗</a>}
        </div>
        <div className="project-card-bottom">
          <span className="owner-name">
            <span className="mini-avatar">
              {getProjectOwner(project).charAt(0).toUpperCase()}
            </span>
            {getProjectOwner(project)}
          </span>

          <div className="project-actions">
            <button className="icon-button" onClick={() => toggleBookmark(project)} aria-label="Bookmark project">☆</button>
            <button
              className="icon-button"
              onClick={() => likeProject(project)}
              aria-label="Like project"
            >
              ♡ <span>{likeCount}</span>
            </button>

            <button
              className="text-button"
              onClick={() => setSelectedProject(project)}
            >
              View details ↗
            </button>
            {isOwner && (
              <>
                <button className="text-button" onClick={() => startEditProject(project)} aria-label="Edit your project">Edit</button>
                <button className="text-button" onClick={() => deleteProject(project)} disabled={busy} aria-label="Delete your project">Delete</button>
              </>
            )}
          </div>
        </div>
      </article>
    );
  }

  function StudentCard({ student }) {
    const skills = Array.isArray(student.skills)
      ? student.skills
      : typeof student.skills === "string"
        ? student.skills.split(",").map((item) => item.trim()).filter(Boolean)
        : [];

    return (
      <article className="student-card">
        <div className="student-avatar">
          {getUserName(student).charAt(0).toUpperCase()}
        </div>

        <h3>{getUserName(student)}</h3>
        <p>{student.bio || "A student ready to learn and collaborate."}</p>

        <div className="tech-list">
          {skills.length ? (
            skills.slice(0, 4).map((skill, index) => (
              <span key={`${skill}-${index}`}>{skill}</span>
            ))
          ) : (
            <span>Skills not added</span>
          )}
        </div>

        <button className="outline-button full-button" onClick={() => openStudentProfile(student)}>
          View full profile ↗
        </button>
        <button className="primary-button full-button" onClick={() => sendFollowRequest(student)}>
          {student.followStatus === "following" ? "Following" : student.followStatus === "requested" ? "Requested" : student.isPrivate ? "Request to follow" : "Follow"}
        </button>
        <button className="primary-button full-button" onClick={() => { setChatTargetId(student._id || student.id); setChatTargetStudent(student); navigate("Messages"); }}>
          Message student
        </button>
      </article>
    );
  }

  return (
    <div className="app-shell">
      {notice && <div className="toast-message">{notice}</div>}

      {!user ? (
        <div className="auth-layout">
          <section className="auth-showcase">
            <img className="auth-cover-image" src={coverImage} alt="Students collaborating on SkillBridge" />
            <button
              className="brand brand-light"
              onClick={() => setPage("Home")}
            >
              <span className="brand-mark">✦</span> SkillBridge
            </button>

            <div className="showcase-content">
              <span className="eyebrow light-eyebrow">
                YOUR SKILLS. YOUR FUTURE.
              </span>

              <h1>
                Build together.
                <br />
                <span>Grow together.</span>
              </h1>

              <p>
                Meet students, share your skills and turn your ideas into
                real projects.
              </p>

              <div className="showcase-stats">
                <div><strong>01</strong><span>Discover skills</span></div>
                <div><strong>02</strong><span>Find your team</span></div>
                <div><strong>03</strong><span>Build something</span></div>
              </div>
            </div>

            <div className="showcase-footer">
              A community for curious minds.
            </div>
          </section>

          <section className="auth-panel">
            <div className="auth-card">
              <span className="eyebrow">
                {authMode === "register" ? "START YOUR JOURNEY" : ["forgot", "recovery"].includes(authMode) ? "ACCOUNT RECOVERY" : authMode === "reset" ? "SECURE YOUR ACCOUNT" : "WELCOME BACK"}
              </span>

              <h2>
                {authMode === "register" ? "Create your account" : authMode === "forgot" ? "Forgot your password?" : authMode === "recovery" ? "Use a recovery code" : authMode === "reset" ? "Create a new password" : "Sign in to SkillBridge"}
              </h2>

              <p className="muted">
                {authMode === "register" ? "Join students who love learning and building." : authMode === "forgot" ? "Enter your registered email and we will send you a secure reset link." : authMode === "recovery" ? "Use one unused backup code saved when you created your account." : authMode === "reset" ? "Choose a strong new password for your SkillBridge account." : "Pick up where your next big idea begins."}
              </p>

              {authMode === "forgot" ? (
                <form onSubmit={handleForgotPassword} className="form-stack">
                  <label>
                    Email address
                    <input required type="email" value={authForm.email} onChange={(event) => setAuthForm({ ...authForm, email: event.target.value })} placeholder="you@example.com" />
                  </label>
                  <button className="primary-button full-button" disabled={busy}>{busy ? "Sending..." : "Send reset link →"}</button>
                  <button type="button" className="text-button" onClick={() => setAuthMode("recovery")}>I have a backup recovery code</button>
                </form>
              ) : authMode === "recovery" ? (
                <form onSubmit={handleRecoveryPasswordReset} className="form-stack">
                  <label>Registered email<input required type="email" value={authForm.email} onChange={event => setAuthForm({...authForm,email:event.target.value})} placeholder="you@example.com" /></label>
                  <label>Unused recovery code<input required value={recoveryCodeInput} onChange={event => setRecoveryCodeInput(event.target.value)} placeholder="XXXX-XXXX-XXXX" /></label>
                  <label>New password<input required minLength={8} type="password" value={resetPassword} onChange={event => setResetPassword(event.target.value)} placeholder="At least 8 characters" /></label>
                  <label>Confirm new password<input required minLength={8} type="password" value={confirmResetPassword} onChange={event => setConfirmResetPassword(event.target.value)} placeholder="Enter password again" /></label>
                  <button className="primary-button full-button" disabled={busy}>{busy ? "Verifying..." : "Reset with recovery code →"}</button>
                </form>
              ) : authMode === "reset" ? (
                <form onSubmit={handleResetPassword} className="form-stack">
                  <label>
                    New password
                    <input required minLength={8} type="password" autoComplete="new-password" value={resetPassword} onChange={(event) => setResetPassword(event.target.value)} placeholder="At least 8 characters" />
                  </label>
                  <label>
                    Confirm new password
                    <input required minLength={8} type="password" autoComplete="new-password" value={confirmResetPassword} onChange={(event) => setConfirmResetPassword(event.target.value)} placeholder="Enter password again" />
                  </label>
                  <button className="primary-button full-button" disabled={busy}>{busy ? "Updating..." : "Update password →"}</button>
                </form>
              ) : (
                <form onSubmit={handleAuth} className="form-stack">
                  {authMode === "register" && (
                    <label>
                      Full name
                      <input required value={authForm.name} onChange={(event) => setAuthForm({ ...authForm, name: event.target.value })} placeholder="Enter your name" />
                    </label>
                  )}

                  <label>
                    Email address
                    <input required type="email" value={authForm.email} onChange={(event) => setAuthForm({ ...authForm, email: event.target.value })} placeholder="you@example.com" />
                  </label>

                  <label>
                    Password
                    <input required minLength={6} type="password" autoComplete={authMode === "login" ? "current-password" : "new-password"} value={authForm.password} onChange={(event) => setAuthForm({ ...authForm, password: event.target.value })} placeholder="At least 6 characters" />
                  </label>

                  {authMode === "login" && (
                    <button type="button" className="auth-forgot-link" onClick={() => setAuthMode("forgot")}>Forgot password?</button>
                  )}

                  <button className="primary-button full-button" disabled={busy}>
                    {busy ? "Please wait..." : authMode === "login" ? "Sign in →" : "Create account →"}
                  </button>
                </form>
              )}

              <p className="auth-switch">
                {authMode === "register" ? "Already have an account?" : authMode === "login" ? "New to SkillBridge?" : "Remembered your password?"}{" "}
                <button type="button" onClick={() => setAuthMode(authMode === "register" ? "login"  : authMode === "login" ? "register" : "login")}>
                  {authMode === "register" ? "Sign in" : authMode === "login" ? "Create Account" : "Back to sign in"}
                </button>
              </p>

              <button className="back-home" onClick={() => { setAuthMode("login"); setPage("Home"); }}>
                ← Back to home
              </button>
            </div>
          </section>
        </div>
      ) : (
        <div className="dashboard-layout">
          <aside className="sidebar">
            <button className="brand" onClick={() => navigate("Dashboard")}>
              <span className="brand-mark">✦</span>
              <span>SkillBridge</span>
            </button>

            <div className="sidebar-label">WORKSPACE</div>

            <nav className="side-nav">
              {navItems.map((item) => (
                <button
                  key={item.name}
                  className={`nav-item ${page === item.name ? "active" : ""}`}
                  onClick={() => navigate(item.name)}
                >
                  <span className="nav-icon">{item.icon}</span>
                  {item.name}
                  {item.name === "Messages" && <span className="nav-dot" />}
                </button>
              ))}
            </nav>

            <div className="sidebar-bottom">
              <div className="sidebar-tip">
                <span>✦</span>
                <strong>Small steps, big things.</strong>
                <p>Your next collaboration could start today.</p>
                <button className="whatsapp-invite" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent("Join me on SkillBridge — discover students, share skills and build projects together! https://skillbridge-garima.vercel.app")}`, "_blank", "noopener,noreferrer")}>↗ Invite on WhatsApp</button>
              </div>

              <button
                className="user-mini"
                onClick={() => navigate("My Profile")}
              >
                <span className="user-avatar">
                  {getUserName(user).charAt(0).toUpperCase()}
                </span>
                <span className="user-mini-info">
                  <strong>{getUserName(user)}</strong>
                  <small>Student account</small>
                </span>
                <span className="more-icon">···</span>
              </button>

              <button className="logout-button" onClick={logout}>
                ↪ Sign out
              </button>
            </div>
          </aside>

          <main className="main-panel">
            <header className="topbar">
              <div className="breadcrumb">
                Workspace <span>/</span> <strong>{page}</strong>
              </div>

              <div className="topbar-right">
                <span className="status-indicator" />
                <span className="online-label">Your workspace</span>
                <button className="top-logout-button" onClick={logout} title="Sign out">↪ Logout</button>
                <button
                  className="top-avatar"
                  onClick={() => navigate("My Profile")}
                >
                  {getUserName(user).charAt(0).toUpperCase()}
                </button>
              </div>
            </header>

            <div className="page-content">
              {page === "Dashboard" && (
                <WorkspaceDashboard
                  user={user}
                  projects={projects}
                  students={students}
                  onNavigate={navigate}
                  onCreateProject={() => navigate("Create Project")}
                />
              )}

              {page === "Explore" && (
                <>
                  <div className="page-heading">
                    <span className="eyebrow">MEET YOUR PEOPLE</span>
                    <h1>Find your people</h1>
                    <p className="muted">
                      Discover students already on SkillBridge. People with skills similar to yours appear first.
                    </p>
                  </div>

                  <button className="whatsapp-invite explore-invite" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent("Join me on SkillBridge — discover students, share skills and build projects together! https://skillbridge-garima.vercel.app")}`, "_blank", "noopener,noreferrer")}>↗ Invite friends on WhatsApp</button>

                  <div className="search-bar">
                    <span>⌕</span>
                    <input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search students or skills..."
                    />
                  </div>

                  <div className="student-grid">
                    {filteredStudents.map((student) => (
                      <StudentCard
                        key={student._id || student.name}
                        student={student}
                      />
                    ))}
                  </div>

                  {filteredStudents.length === 0 && (
                    <div className="empty-state">
                      <span>⌕</span>
                      <h3>No students found</h3>
                      <p>Try a different name or skill.</p>
                    </div>
                  )}
                </>
              )}

              {page === "Projects" && (
                <>
                  <div className="page-heading heading-with-action">
                    <div>
                      <span className="eyebrow">IDEAS IN MOTION</span>
                      <h1>Community projects</h1>
                      <p className="muted">
                        Discover what students are building and find an idea to join.
                      </p>
                    </div>
                    <button
                      className="primary-button"
                      onClick={() => navigate("Create Project")}
                    >
                      ＋ Share a project
                    </button>
                  </div>

                  <div className="search-bar">
                    <span>⌕</span>
                    <input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search projects, categories or tech..."
                    />
                  </div>

                  <div className="project-grid">
                    {filteredProjects.map((project) => (
                      <ProjectCard
                        key={project._id || project.title}
                        project={project}
                      />
                    ))}
                  </div>

                  {filteredProjects.length === 0 && (
                    <div className="empty-state">
                      <span>▧</span>
                      <h3>No projects found</h3>
                      <p>Try another search or create a new project.</p>
                    </div>
                  )}
                </>
              )}

              {(page === "Create Project" || page === "Edit Project") && (
                <div className="form-page">
                  <div className="page-heading">
                    <span className="eyebrow">SHARE YOUR IDEA</span>
                    <h1>{editingProjectId ? "Edit your project" : "Create a project"}</h1>
                    <p className="muted">
                      Give your idea a home and invite others to build with you.
                    </p>
                  </div>

                  <form className="content-form" onSubmit={createProject}>
                    <label>
                      Project title
                      <input
                        required
                        value={projectForm.title}
                        onChange={(event) =>
                          setProjectForm({
                            ...projectForm,
                            title: event.target.value,
                          })
                        }
                        placeholder="e.g. Campus Event Planner"
                      />
                    </label>

                    <label>
                      Short description
                      <textarea
                        required
                        rows="4"
                        value={projectForm.description}
                        onChange={(event) =>
                          setProjectForm({
                            ...projectForm,
                            description: event.target.value,
                          })
                        }
                        placeholder="What are you building?"
                      />
                    </label>

                    <label>
                      Category
                      <select
                        value={projectForm.category}
                        onChange={(event) =>
                          setProjectForm({
                            ...projectForm,
                            category: event.target.value,
                          })
                        }
                      >
                        <option>Web Development</option>
                        <option>Mobile App</option>
                        <option>Artificial Intelligence</option>
                        <option>Data Science</option>
                        <option>UI/UX Design</option>
                        <option>Productivity</option>
                        <option>Community</option>
                        <option>Other</option>
                      </select>
                    </label>

                    <label>
                      Technologies
                      <input
                        value={projectForm.techStack}
                        onChange={(event) =>
                          setProjectForm({
                            ...projectForm,
                            techStack: event.target.value,
                          })
                        }
                        placeholder="React, Node.js, MongoDB"
                      />
                      <small>Separate technologies with commas.</small>
                    </label>

                    <label>GitHub repository URL
                      <input type="url" value={projectForm.github || ""} onChange={event => setProjectForm({ ...projectForm, github: event.target.value })} placeholder="https://github.com/username/project" />
                    </label>
                    <label>Live demo URL
                      <input type="url" value={projectForm.liveDemo || ""} onChange={event => setProjectForm({ ...projectForm, liveDemo: event.target.value })} placeholder="https://your-project.vercel.app" />
                    </label>

                    <div className="form-actions">
                      <button
                        type="button"
                        className="outline-button"
                        onClick={() => { setEditingProjectId(null); setProjectForm({ title: "", description: "", category: "Web Development", techStack: "", github: "", liveDemo: "" }); navigate("Projects"); }}
                      >
                        Cancel
                      </button>
                      <button className="primary-button" disabled={busy}>
                        {busy ? (editingProjectId ? "Saving..." : "Publishing...") : (editingProjectId ? "Save changes →" : "Publish project →")}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {page === "My Profile" && (
                <div className="form-page">
                  <div className="page-heading">
                    <span className="eyebrow">YOUR STORY</span>
                    <h1>My profile</h1>
                    <p className="muted">
                      Tell the community what you are learning and what you love to build.
                    </p>
                  </div>

                  <div className="profile-intro">
                    <div className="profile-avatar" style={profile.avatar ? { backgroundImage: `url(${profile.avatar})`, backgroundSize: "cover", backgroundPosition: "center", color: "transparent" } : {}}>
                      {!profile.avatar && getUserName(user).charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <h2>{getUserName(user)}</h2>
                      <p>{user.email || "Student member"}</p>
                    </div>
                  </div>

                  <form className="content-form" onSubmit={saveProfile}>
                    <label>Profile photo
                      <input type="file" accept="image/*" onChange={handleAvatarUpload} />
                      <small>Choose an image up to 2 MB. It will be saved with your profile.</small>
                    </label>
                    {profile.avatar && <button type="button" className="text-button" onClick={() => setProfile({ ...profile, avatar: "" })}>Remove profile photo</button>}
                    <label>Profile cover photo<input type="file" accept="image/*" onChange={handleCoverUpload} /><small>Optional banner image, up to 2 MB.</small></label>
                    <label>Portfolio URL<input type="url" value={profile.portfolio || ""} onChange={event => setProfile({ ...profile, portfolio: event.target.value })} placeholder="https://yourportfolio.com" /></label>
                    <label>Resume link<input type="url" value={profile.resumeUrl || ""} onChange={event => setProfile({ ...profile, resumeUrl: event.target.value })} placeholder="Secure link to your PDF resume" /></label>
                    <div className="privacy-setting"><div><strong>Your network</strong><p className="muted">See who follows you and who you follow.</p></div><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button type="button" className="outline-button" onClick={() => navigate("Followers")}>Followers</button><button type="button" className="outline-button" onClick={() => navigate("Following")}>Following</button></div></div>
                    <div className="privacy-setting">
                      <div><strong>Account privacy</strong><p className="muted">{profilePrivate ? "Only approved followers can see your full profile and projects." : "Your profile and projects are visible to the community."}</p></div>
                      <button type="button" className="outline-button" onClick={togglePrivacy}>{profilePrivate ? "Switch to public" : "Switch to private"}</button>
                    </div>
                    <label>
                      Full name
                      <input
                        required
                        value={profile.name}
                        onChange={(event) =>
                          setProfile({ ...profile, name: event.target.value })
                        }
                      />
                    </label>

                    <label>
                      About you
                      <textarea
                        rows="4"
                        value={profile.bio}
                        onChange={(event) =>
                          setProfile({ ...profile, bio: event.target.value })
                        }
                        placeholder="Tell others a little about yourself..."
                      />
                    </label>

                    <label>
                      Skills
                      <input
                        value={profile.skills}
                        onChange={(event) =>
                          setProfile({ ...profile, skills: event.target.value })
                        }
                        placeholder="React, Python, UI Design"
                      />
                      <small>Separate skills with commas.</small>
                    </label>

                    <label>
                      College or university
                      <input
                        value={profile.college}
                        onChange={(event) =>
                          setProfile({ ...profile, college: event.target.value })
                        }
                        placeholder="Your college name"
                      />
                    </label>

                    <label>
                      GitHub profile
                      <input
                        value={profile.github}
                        onChange={(event) =>
                          setProfile({ ...profile, github: event.target.value })
                        }
                        placeholder="https://github.com/username"
                      />
                    </label>

                    <label>
                      LinkedIn profile
                      <input
                        value={profile.linkedin}
                        onChange={(event) =>
                          setProfile({ ...profile, linkedin: event.target.value })
                        }
                        placeholder="https://linkedin.com/in/username"
                      />
                    </label>

                    <button className="primary-button" disabled={busy}>
                      {busy ? "Saving..." : "Save profile →"}
                    </button>
                  </form>
                </div>
              )}

              {page === "Follow Requests" && (
                <section className="form-page"><div className="page-heading"><span className="eyebrow">YOUR COMMUNITY</span><h1>Follow requests</h1><p className="muted">Approve or decline people who want to follow your private account.</p><button className="outline-button" onClick={loadFollowRequests}>Refresh requests</button></div>
                  {followRequests.length ? followRequests.map(item => <div className="student-card" key={item.from._id}><h3>{item.from.name}</h3><p>{item.from.college || "Student"}</p><button className="primary-button" onClick={() => respondToFollowRequest(item.from._id, "approve")}>Approve</button> <button className="outline-button" onClick={() => respondToFollowRequest(item.from._id, "reject")}>Decline</button></div>) : <div className="empty-state"><h3>No pending requests</h3><p>New follow requests will appear here.</p></div>}
                </section>
              )}
              {(page === "Followers" || page === "Following") && (
                <section className="form-page"><div className="page-heading"><span className="eyebrow">YOUR NETWORK</span><h1>{page}</h1><p className="muted">{connections.length} {page.toLowerCase()} on your SkillBridge account.</p><button className="outline-button" onClick={() => loadConnections(page.toLowerCase())}>Refresh list</button></div>
                  {connections.length ? <div className="student-grid">{connections.map(person => <article className="student-card" key={person._id}><div className="student-avatar">{(person.name || "S").charAt(0).toUpperCase()}</div><h3>{person.name}</h3><p>{person.college || "Student"}</p><button className="outline-button full-button" onClick={() => openStudentProfile(person)}>View profile</button></article>)}</div> : <div className="empty-state"><h3>No {page.toLowerCase()} yet</h3><p>Your {page.toLowerCase()} will appear here.</p></div>}
                </section>
              )}
              {page === "Account Security" && (
                <section className="form-page"><div className="page-heading"><span className="eyebrow">PROTECT YOUR ACCOUNT</span><h1>Account security</h1><p className="muted">Generate backup recovery codes. Each code can be used once to reset your password without email OTP.</p></div><div className="privacy-setting"><div><strong>10 backup recovery codes</strong><p className="muted">Codes are stored as secure hashes. Generate a fresh set to replace any old set.</p></div><button className="primary-button" onClick={regenerateRecoveryCodes}>Generate new codes</button></div></section>
              )}
              {page === "Stories" && (
                <section className="form-page"><div className="page-heading"><span className="eyebrow">STUDENT MOMENTS</span><h1>Stories</h1><p className="muted">Share a project update or campus moment. Stories expire after 24 hours.</p></div>
                  <form className="content-form" onSubmit={publishStory}><label>Upload story photo<input type="file" accept="image/*" onChange={handleStoryUpload} /></label><label>Or image URL (secure https link)<input type="url" value={storyUrl} onChange={e => { setStoryUrl(e.target.value); setStoryFile(""); }} placeholder="https://..." /></label>{storyFile && <small>Photo selected and ready to share.</small>}<label>Caption<input value={storyCaption} onChange={e => setStoryCaption(e.target.value)} maxLength={300} placeholder="What are you working on?" /></label><button className="primary-button">Share story</button></form>
                  <div className="student-grid">{stories.map(story => <article className="student-card" key={story._id}><img src={story.mediaUrl} alt="Student story" style={{ width: "100%", borderRadius: 12, maxHeight: 240, objectFit: "cover" }} /><h3>{story.user?.name || "Student"}</h3><p>{story.caption}</p></article>)}</div>
                </section>
              )}

              {page === "Messages" && <Messages currentUser={user} initialStudentId={chatTargetId} initialStudent={chatTargetStudent} />}

              {page === "Home" && (
                <div className="page-heading">
                  <span className="eyebrow">WELCOME TO SKILLBRIDGE</span>
                  <h1>Learn. Build. Connect.</h1>
                  <p className="muted">
                    Your student community for discovering skills and building projects together.
                  </p>
                  <button
                    className="primary-button"
                    onClick={() => navigate("Dashboard")}
                  >
                    Open dashboard →
                  </button>
                </div>
              )}
            </div>

            <footer className="main-footer">
              <span>SkillBridge</span>
              <span>Learn together. Build together.</span>
            </footer>
          </main>
        </div>
      )}

      {recoveryCodes.length > 0 && (
        <div className="modal-backdrop" onClick={() => setRecoveryCodes([])}>
          <section className="project-modal" onClick={event => event.stopPropagation()}>
            <h2>Save your 10 recovery codes</h2>
            <p>These codes are shown only now. Download or copy them and keep them private. Each code works once.</p>
            <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8,margin:"18px 0"}}>{recoveryCodes.map(code => <code key={code} style={{padding:10,background:"rgba(120,120,160,.15)",borderRadius:8}}>{code}</code>)}</div>
            <button className="primary-button full-button" onClick={downloadRecoveryCodes}>Download recovery codes</button>
            <button className="outline-button full-button" onClick={() => { navigator.clipboard?.writeText(recoveryCodes.join("\n")); showNotice("Recovery codes copied."); }}>Copy all codes</button>
            <button className="text-button" onClick={() => setRecoveryCodes([])}>I saved them — close</button>
          </section>
        </div>
      )}
      {selectedStudent && (
        <div className="modal-backdrop" onClick={() => setSelectedStudent(null)}>
          <section className="project-modal" onClick={event => event.stopPropagation()}>
            <button className="modal-close" onClick={() => setSelectedStudent(null)}>×</button>
            <div className="profile-intro">
              <div className="profile-avatar" style={selectedStudent.avatar ? { backgroundImage: `url(${selectedStudent.avatar})`, backgroundSize: "cover", color: "transparent" } : {}}>{!selectedStudent.avatar && getUserName(selectedStudent).charAt(0).toUpperCase()}</div>
              <div><h2>{getUserName(selectedStudent)}</h2><p>{selectedStudent.college || "Student"}</p></div>
            </div>
            {selectedStudent.private ? <p>This is a private account. Send a follow request to see their full profile and projects.</p> : <>
              <p>{selectedStudent.bio || "No bio added yet."}</p>
              <p><strong>Course:</strong> {selectedStudent.course || "Not added"} · {selectedStudent.year || ""}</p>
              <p><strong>Skills:</strong> {(selectedStudent.skills || []).join(", ") || "Not added"}</p>
              {selectedStudent.github && <p><a href={selectedStudent.github} target="_blank" rel="noreferrer">GitHub profile ↗</a></p>}
              {selectedStudent.linkedin && <p><a href={selectedStudent.linkedin} target="_blank" rel="noreferrer">LinkedIn ↗</a></p>}
              <h3>Projects</h3>
              {selectedStudentProjects.map(project => <div key={project._id} className="modal-meta"><strong>{project.title}</strong><span>{project.description}</span></div>)}
            </>}
            {String(selectedStudent._id) !== String(user?._id) && <>
              <button className="primary-button full-button" onClick={() => sendFollowRequest(selectedStudent)}>{selectedStudent.followStatus === "following" ? "Following" : selectedStudent.followStatus === "requested" ? "Requested" : selectedStudent.isPrivate ? "Request to follow" : "Follow"}</button>
              <div style={{ display: "flex", gap: 10, marginTop: 12 }}><button className="text-button" onClick={() => moderateStudent(selectedStudent, "report")}>Report account</button><button className="text-button" onClick={() => moderateStudent(selectedStudent, "block")}>Block account</button></div>
            </>}
          </section>
        </div>
      )}

      {selectedProject && (
        <div
          className="modal-backdrop"
          onClick={() => setSelectedProject(null)}
        >
          <section
            className="project-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="modal-close"
              onClick={() => setSelectedProject(null)}
            >
              ×
            </button>

            <span className="category-pill">
              {selectedProject.category || "Student Project"}
            </span>

            <h2>{selectedProject.title}</h2>
            <p>
              {selectedProject.description || "No description has been added yet."}
            </p>

            {selectedProject.github && <p><a href={selectedProject.github} target="_blank" rel="noreferrer">Open GitHub repository ↗</a></p>}
            {selectedProject.liveDemo && <p><a href={selectedProject.liveDemo} target="_blank" rel="noreferrer">Open live demo ↗</a></p>}
            <div className="modal-meta">
              <strong>Created by</strong>
              <span>{getProjectOwner(selectedProject)}</span>
            </div>

            <div className="modal-meta">
              <strong>Technologies</strong>
              <span>
                {Array.isArray(selectedProject.techStack) &&
                selectedProject.techStack.length
                  ? selectedProject.techStack.join(", ")
                  : "Not specified"}
              </span>
            </div>

            <h3>Comments</h3>
            {(selectedProject.comments || []).map((comment, index) => <div className="modal-meta" key={comment._id || index}><strong>{comment.user?.name || "Student"}</strong><span>{comment.text}</span></div>)}
            <form className="content-form" onSubmit={addProjectComment}><label>Add a comment<textarea rows="2" value={commentText} onChange={event => setCommentText(event.target.value)} maxLength={1000} placeholder="Share a thought..." /></label><button className="outline-button">Post comment</button></form>
            <button
              className="primary-button full-button"
              onClick={() => {
                setSelectedProject(null);
                setPage("Messages");
              }}
            >
              Connect about this project ↗
            </button>
          </section>
        </div>
      )}
    </div>
  );
}

export default App;

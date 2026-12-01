const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const nodemailer = require("nodemailer");
const User = require("../models/User");

function makeToken(user) {
  return jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: "7d" });
}

function createRecoveryCodes() {
  return Array.from({ length: 10 }, () => {
    const raw = crypto.randomBytes(6).toString("hex").toUpperCase();
    return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
  });
}
function hashRecoveryCode(code) {
  return crypto.createHash("sha256").update(String(code).replace(/[^a-z0-9]/gi, "").toUpperCase()).digest("hex");
}

function publicUser(user) {
  return {
    _id: user._id, id: user._id, name: user.name, email: user.email,
    bio: user.bio, college: user.college || user.university || "", university: user.university || "", course: user.course || "", year: user.year || "", skills: user.skills || [], avatar: user.avatar,
    github: user.github, linkedin: user.linkedin, role: user.role, isPrivate: Boolean(user.isPrivate), followersCount: (user.followers || []).length, followingCount: (user.following || []).length
  };
}

function createMailTransport() {
  // Brevo and other SMTP providers work without a Gmail account.
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: String(process.env.SMTP_SECURE || "false") === "true",
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
    });
  }
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) return null;
  return nodemailer.createTransport({
    service: process.env.EMAIL_SERVICE || "gmail",
    auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS }
  });
}

exports.register = async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) return res.status(400).json({ success: false, message: "Name, email and password are required." });
    if (password.length < 6) return res.status(400).json({ success: false, message: "Password must be at least 6 characters." });
    const normalizedEmail = String(email).toLowerCase().trim();
    if (await User.findOne({ email: normalizedEmail })) return res.status(409).json({ success: false, message: "An account with this email already exists." });
    const hashed = await bcrypt.hash(password, 12);
    const recoveryCodes = createRecoveryCodes();
    const user = await User.create({ name: name.trim(), email: normalizedEmail, password: hashed, recoveryCodeHashes: recoveryCodes.map(hashRecoveryCode), recoveryCodesGeneratedAt: new Date() });
    res.status(201).json({ success: true, message: "Account created successfully. Save your recovery codes now; they will not be shown again.", token: makeToken(user), user: publicUser(user), recoveryCodes });
  } catch (error) {
    if (error && error.code === 11000) {
      return res.status(409).json({ success: false, message: "An account with this email already exists." });
    }
    console.error("Registration failed:", error.message);
    return res.status(500).json({ success: false, message: "Registration failed. Please try again." });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ success: false, message: "Email and password are required." });
    const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select("+password");
    if (!user || !(await bcrypt.compare(password, user.password))) return res.status(401).json({ success: false, message: "Invalid email or password." });
    res.json({ success: true, message: "Login successful.", token: makeToken(user), user: publicUser(user) });
  } catch (error) {
    res.status(500).json({ success: false, message: "Login failed." });
  }
};

// Always return the same response so the endpoint cannot be used to discover registered emails.
exports.forgotPassword = async (req, res) => {
  const genericMessage = "If an account exists for this email, a password reset link has been sent.";
  try {
    const email = String(req.body.email || "").toLowerCase().trim();
    if (!email) return res.status(400).json({ success: false, message: "Please enter your email address." });

    const transport = createMailTransport();
    if (!transport) {
      return res.status(503).json({ success: false, message: "Password reset email is not configured yet. Please contact the SkillBridge administrator." });
    }

    const user = await User.findOne({ email });
    if (!user) return res.json({ success: true, message: genericMessage });

    const rawToken = crypto.randomBytes(32).toString("hex");
    user.passwordResetToken = crypto.createHash("sha256").update(rawToken).digest("hex");
    user.passwordResetExpires = new Date(Date.now() + 15 * 60 * 1000);
    await user.save({ validateBeforeSave: false });

    const frontendUrl = (process.env.FRONTEND_URL || process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
    const resetUrl = `${frontendUrl}/?resetToken=${rawToken}`;
    try {
      await transport.sendMail({
        from: process.env.EMAIL_FROM || process.env.SMTP_USER || process.env.EMAIL_USER,
        to: user.email,
        subject: "Reset your SkillBridge password",
        text: `Hello ${user.name},\n\nUse this link to reset your SkillBridge password. It expires in 15 minutes and can only be used once:\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
        html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:28px;color:#172033"><h2 style="color:#5b5ce2">Reset your SkillBridge password</h2><p>Hello ${String(user.name).replace(/[&<>"']/g, "")},</p><p>We received a request to reset your password. This secure link expires in <b>15 minutes</b> and can only be used once.</p><p style="margin:28px 0"><a href="${resetUrl}" style="background:#5b5ce2;color:#fff;text-decoration:none;padding:13px 22px;border-radius:8px;display:inline-block">Reset password</a></p><p>If the button does not work, copy this link into your browser:</p><p style="word-break:break-all">${resetUrl}</p><p>If you did not request this, ignore this email.</p></div>`
      });
    } catch (mailError) {
      user.passwordResetToken = null;
      user.passwordResetExpires = null;
      await user.save({ validateBeforeSave: false });
      console.error("Password reset email failed:", mailError.message);
      return res.status(502).json({ success: false, message: "We could not send the reset email. Please try again later." });
    }

    return res.json({ success: true, message: genericMessage });
  } catch (error) {
    console.error("Forgot password error:", error.message);
    return res.status(500).json({ success: false, message: "Could not process the password reset request." });
  }
};

exports.resetPassword = async (req, res) => {
  try {
    const { token, password } = req.body;
    if (!token || !password) return res.status(400).json({ success: false, message: "Reset token and new password are required." });
    if (String(password).length < 8) return res.status(400).json({ success: false, message: "Password must be at least 8 characters long." });

    const hashedToken = crypto.createHash("sha256").update(String(token)).digest("hex");
    const user = await User.findOne({
      passwordResetToken: hashedToken,
      passwordResetExpires: { $gt: new Date() }
    }).select("+passwordResetToken +passwordResetExpires +password");

    if (!user) return res.status(400).json({ success: false, message: "This reset link is invalid or has expired. Please request a new one." });

    user.password = await bcrypt.hash(password, 12);
    user.passwordResetToken = null;
    user.passwordResetExpires = null;
    await user.save();
    return res.json({ success: true, message: "Password updated successfully. You can now sign in with your new password." });
  } catch (error) {
    console.error("Reset password error:", error.message);
    return res.status(500).json({ success: false, message: "Could not reset your password. Please try again." });
  }
};

exports.resetWithRecoveryCode = async (req, res) => {
  try {
    const email = String(req.body.email || "").toLowerCase().trim();
    const code = String(req.body.code || "").trim();
    const password = String(req.body.password || "");
    if (!email || !code || password.length < 8) return res.status(400).json({ success: false, message: "Email, recovery code and a password of at least 8 characters are required." });
    const user = await User.findOne({ email }).select("+recoveryCodeHashes +password");
    if (!user) return res.status(400).json({ success: false, message: "Invalid email or recovery code." });
    const hash = hashRecoveryCode(code);
    const index = user.recoveryCodeHashes.indexOf(hash);
    if (index < 0) return res.status(400).json({ success: false, message: "Invalid or already-used recovery code." });
    user.recoveryCodeHashes.splice(index, 1);
    user.password = await bcrypt.hash(password, 12);
    await user.save();
    return res.json({ success: true, remainingCodes: user.recoveryCodeHashes.length, message: "Password reset successfully. This recovery code has been used." });
  } catch (error) {
    console.error("Recovery reset failed:", error.message);
    return res.status(500).json({ success: false, message: "Could not reset password." });
  }
};

exports.regenerateRecoveryCodes = async (req, res) => {
  try {
    const password = String(req.body.password || "");
    const user = await User.findById(req.user._id).select("+password +recoveryCodeHashes");
    if (!user || !(await bcrypt.compare(password, user.password))) return res.status(401).json({ success: false, message: "Enter your current password to generate new recovery codes." });
    const recoveryCodes = createRecoveryCodes();
    user.recoveryCodeHashes = recoveryCodes.map(hashRecoveryCode);
    user.recoveryCodesGeneratedAt = new Date();
    await user.save();
    return res.json({ success: true, recoveryCodes, message: "New recovery codes generated. Previous codes are now invalid." });
  } catch (error) {
    console.error("Recovery code generation failed:", error.message);
    return res.status(500).json({ success: false, message: "Could not generate recovery codes." });
  }
};

exports.me = (req, res) => res.json({ success: true, user: publicUser(req.user) });

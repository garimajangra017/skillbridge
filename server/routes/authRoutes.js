const router = require("express").Router();
const { register, login, me, forgotPassword, resetPassword, resetWithRecoveryCode, regenerateRecoveryCodes } = require("../controllers/authController");
const auth = require("../middleware/authMiddleware");

router.post("/register", register);
router.post("/login", login);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);
router.post("/reset-with-recovery-code", resetWithRecoveryCode);
router.post("/recovery-codes/regenerate", auth, regenerateRecoveryCodes);
router.get("/me", auth, me);

module.exports = router;

import express from "express";
import {
  registerUser,
  loginUser,
  me,
  updateProfile,
} from "../controllers/authController.js";
import { protect } from "../middleware/auth.js";

//create express router  and  mount all our off controller functions  plus the protect middleware

const router = express.Router();

router.post("/register", registerUser);
router.post("/login", loginUser); // first two  routes are public any one can hit them  to register or login  but the next two routes are protected and require a valid JWT token to access
router.get("/me", protect, me);
router.put("/me", protect, updateProfile);

export default router;

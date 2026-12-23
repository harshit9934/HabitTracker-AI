import "dotenv/config";
import express from "express";
import cors from "cors";
import { connectDB } from "../config/db.js";
import { notFound, errorHandler } from "../middleware/handler.js";
import authRoutes from "../routes/auth.js";
import habitRoutes from "../routes/habit.js";
import logRoutes from "../routes/log.js";
import aiRoutes from "../routes/ai.js";

const app = express();
const allowedOrigins = (process.env.CLIENT_URLS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const corsOptions = {
  origin: (origin, cb) => {
    // allow request  with no origin
    if (!origin) return cb(null, true);
    //alows any localhost
    if (/^https?:\/\/(localhost|127\.0\.0\.1)(:[0-9]+)?$/.test(origin)) {
      return cb(null, true);
    }
    // allow anything explicitly listed in the environment variable
    if (allowedOrigins.includes(origin)) return cb(null, true);
    return cb(new Error(`Origin ${origin} is not allowed by CORS`));
  },
  credentials: true,
  optionsSuccessStatus: 200,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
};
app.use(cors(corsOptions));
app.options("*", cors(corsOptions));
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});
// auth routes
app.use("/api/auth", authRoutes);

// habit routes
app.use("/api/habits", habitRoutes);

// log routes
app.use("/api/logs", logRoutes);
app.use("/api/ai", aiRoutes);

// error handling middleware
app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 8000;
connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
  });
});

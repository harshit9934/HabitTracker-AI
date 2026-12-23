import "dotenv/config";
import { randomBytes } from "node:crypto";
import mongoose from "mongoose";
import { format, getDay, subDays } from "date-fns";
import { connectDB } from "../config/db.js";
import User from "../models/user.js";
import Habit from "../models/Habit.js";
import HabitLog from "../models/HabitLog.js";
import AIInsight from "../models/AlInsight.js";

const DEMO_EMAIL = (
  process.env.DEMO_USER_EMAIL || "demo@habit-tracker.test"
)
  .trim()
  .toLowerCase();
const configuredPassword = process.env.DEMO_USER_PASSWORD;
if (process.env.NODE_ENV === "production" && !configuredPassword) {
  throw new Error(
    "Set DEMO_USER_PASSWORD before seeding in production.",
  );
}
const DEMO_PASSWORD = configuredPassword || randomBytes(12).toString("hex");
const DEMO_NAME = "Habit Tracker Demo";
const todayKey = () => format(new Date(), "yyyy-MM-dd");

if (!DEMO_PASSWORD || DEMO_PASSWORD.length < 6) {
  throw new Error(
    "Set DEMO_USER_PASSWORD to a password with at least 6 characters before seeding.",
  );
}

const HABIT_TEMPLATES = [
  {
    name: "Drink a glass of water",
    description: "Start the day hydrated.",
    category: "Health",
    frequency: "Daily",
    targetDays: 7,
    color: "#38bdf8",
    icon: "💧",
    _streakProb: 0.97,
  },
  {
    name: "Read for 20 minutes",
    description: "Make steady progress through a book.",
    category: "Learning",
    frequency: "Daily",
    targetDays: 6,
    color: "#a78bfa",
    icon: "📚",
    _streakProb: 0.82,
  },
  {
    name: "Meditate",
    description: "Take a few quiet minutes to reset.",
    category: "Mindfulness",
    frequency: "Daily",
    targetDays: 6,
    color: "#34d399",
    icon: "🧘",
    _streakProb: 0.88,
  },
  {
    name: "Go for a run",
    description: "Get outside and move at a comfortable pace.",
    category: "Fitness",
    frequency: "Weekly",
    targetDays: 4,
    color: "#fb7185",
    icon: "🏃",
    _streakProb: 0.72,
    _pattern: { weekendMultiplier: 0.35 },
  },
  {
    name: "Write in a journal",
    description: "Write a few lines about the day.",
    category: "Mindfulness",
    frequency: "Daily",
    targetDays: 5,
    color: "#fbbf24",
    icon: "✍️",
    _streakProb: 0.68,
    _dropOff: { days: 14, multiplier: 0.2 },
    _brokeAt: 35,
  },
  {
    name: "Practice Spanish",
    description: "Practice vocabulary or complete a short lesson.",
    category: "Learning",
    frequency: "Daily",
    targetDays: 5,
    color: "#f97316",
    icon: "🗣️",
    _streakProb: 0.76,
    _dropOff: { days: 14, multiplier: 0.2 },
  },
  {
    name: "Plan tomorrow",
    description: "Write down the most important task for tomorrow.",
    category: "Productivity",
    frequency: "Weekly",
    targetDays: 5,
    color: "#818cf8",
    icon: "📝",
    _streakProb: 0.7,
    _pattern: { weekendMultiplier: 0.25 },
  },
  {
    name: "Call or message family",
    description: "Make time to stay connected with someone you care about.",
    category: "Social",
    frequency: "Weekly",
    targetDays: 3,
    color: "#f472b6",
    icon: "📞",
    _streakProb: 0.55,
    _pattern: { weekendMultiplier: 1.4 },
  },
];

const createRandom = (seed) => {
  let state = seed >>> 0;
  if (state === 0) state = 0x5eed1234;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
};

const createCompletionLogs = (userId, habits, today) => {
  const logs = [];

  for (let habitIndex = 0; habitIndex < HABIT_TEMPLATES.length; habitIndex += 1) {
    const template = HABIT_TEMPLATES[habitIndex];
    const habit = habits[habitIndex];
    const seed = template.name.length ^ Math.imul(habitIndex + 1, 0x9e3779b9);
    const random = createRandom(seed);

    for (let daysAgo = 89; daysAgo >= 0; daysAgo -= 1) {
      if (
        template._brokeAt !== undefined &&
        daysAgo >= template._brokeAt &&
        daysAgo < template._brokeAt + 5
      ) {
        continue;
      }

      let probability = template._streakProb;
      const weekday = getDay(subDays(today, daysAgo));
      const isWeekend = weekday === 0 || weekday === 6;

      if (isWeekend && template._pattern) {
        probability *= template._pattern.weekendMultiplier;
      }
      if (template._dropOff && daysAgo < template._dropOff.days) {
        probability *= template._dropOff.multiplier;
      }

      const completionDate = subDays(today, daysAgo);
      const forceTodayCompletion = daysAgo === 0 && habitIndex < 4;
      if (forceTodayCompletion || random() < Math.min(1, probability)) {
        logs.push({
          userId,
          habitId: habit._id,
          completeDate: format(completionDate, "yyyy-MM-dd"),
          createdAt: completionDate,
          updatedAt: completionDate,
        });
      }
    }
  }

  return logs;
};

const seed = async () => {
  await connectDB();

  try {
    let demoUser = await User.findOne({ email: DEMO_EMAIL });
    if (!demoUser) {
      demoUser = await User.create({
        name: DEMO_NAME,
        email: DEMO_EMAIL,
        password: DEMO_PASSWORD,
        avatar: "H",
      });
    } else {
      demoUser.name = DEMO_NAME;
      demoUser.password = DEMO_PASSWORD;
      demoUser.avatar = "H";
      await demoUser.save();
    }

    await Promise.all([
      HabitLog.deleteMany({ userId: demoUser._id }),
      Habit.deleteMany({ userId: demoUser._id }),
      AIInsight.deleteMany({ userId: demoUser._id }),
    ]);

    const today = new Date();
    today.setHours(12, 0, 0, 0);
    const firstSeedDate = subDays(today, 89);
    const habits = await Habit.insertMany(
      HABIT_TEMPLATES.map((template, order) => {
        const habit = { ...template, userId: demoUser._id, order };
        delete habit._streakProb;
        delete habit._pattern;
        delete habit._dropOff;
        delete habit._brokeAt;
        return {
          ...habit,
          createdAt: firstSeedDate,
          updatedAt: today,
        };
      }),
    );

    const logs = createCompletionLogs(demoUser._id, habits, today);
    await HabitLog.insertMany(logs, { ordered: false });

    console.log(`Seeded demo account: ${DEMO_EMAIL}`);
    console.log(`Created ${habits.length} habits and ${logs.length} completion logs.`);
    console.log(`Demo login password: ${DEMO_PASSWORD}`);
    console.log(`Today's date key: ${todayKey()}`);
  } finally {
    await mongoose.disconnect();
  }
};

seed().catch((error) => {
  console.error("Failed to seed demo data:", error.message);
  process.exitCode = 1;
});

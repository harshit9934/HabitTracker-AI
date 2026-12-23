import Habit from "../models/Habit.js";
import HabitLog from "../models/HabitLog.js";
import AIInsight from "../models/AlInsight.js";
import {
  chatCompletetion,
  isAiEnabled,
  SYSTEM_PROMPTS,
} from "../utils/aiService.js";
import { lastNDays, todayKey, toDateKey } from "../utils/dateHelper.js";
import mongoose from "mongoose";
import { getDay, subDays } from "date-fns";

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const buildweeklyContent = async (userId) => {
  const habits = await Habit.find({ userId, isArchived: false }).lean();
  const days = lastNDays(7).map(toDateKey);
  const logs = await HabitLog.find({
    userId,
    completeDate: { $gte: days[0], $lte: days[days.length - 1] },
    habitId: { $in: habits.map((habit) => habit._id) },
  }).lean();
  const perHabit = habits.map((h) => {
    const completed = logs.filter(
      (l) => String(l.habitId) === String(h._id),
    ).length;
    return {
      name: h.name,
      category: h.category,
      frequency: h.frequency,
      completedDays: completed,
      targetDays: h.targetDays,
    };
  });
  return { days, perHabit };
};
export const weeklyReport = async (req, res) => {
  try {
    const ctx = await buildweeklyContent(req.user._id);
    if (!ctx.perHabit.length) {
      return res.json({
        content: "Create a habit to get your first weekly report.",
      });
    }
    const userMessage = `Here is the user's habit data for the past 7 days (${ctx.days[0]} to ${ctx.days[6]}):\n\n${ctx.perHabit
      .map(
        (h) =>
          `- ${h.name} (${h.category}, ${h.frequency}): completed ${h.completedDays} of 7 days; target ${h.targetDays}/week`,
      )
      .join("\n")}\n\nWrite a personalized, data-grounded weekly report.`;
    const result = await chatCompletetion({
      system: SYSTEM_PROMPTS.weekly,
      user: userMessage,
    });
    if (!result.ok || !result.content) {
      return res.status(503).json({
        message: "The weekly report service is currently unavailable",
      });
    }

    await AIInsight.create({
      userId: req.user._id,
      type: "weekly",
      content: result.content,
    });
    return res.json({ content: result.content });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const suggesHabits = async (req, res) => {
  try {
    const { goals, productiveTime, struggles } = req.body;
    const userMsg = `User goals: ${goals || "not provided"}
Most productive time: ${productiveTime || "not provided"}
Past struggles: ${struggles || "not provided"}

Suggest 3 personalized habits. Return JSON only, in the form {"suggestions": [...]}.`;
    const result = await chatCompletetion({
      system: SYSTEM_PROMPTS.suggestion,
      user: userMsg,
    });
    if (!result.ok || !result.content) {
      return res.status(503).json({
        message:
          result.content || "The habit suggestion service is unavailable",
      });
    }

    let parsed;
    try {
      parsed = JSON.parse(result.content.replace(/```json|```/g, "").trim());
    } catch (err) {
      console.error("Could not parse AI habit suggestions:", err.message);
      return res
        .status(502)
        .json({ message: "The AI returned invalid habit suggestions" });
    }
    const suggestions = parsed.suggestions;
    if (!Array.isArray(suggestions) || suggestions.length === 0) {
      return res
        .status(502)
        .json({ message: "The AI did not return any habit suggestions" });
    }

    await AIInsight.create({
      userId: req.user._id,
      type: "suggestion",
      content: JSON.stringify(suggestions),
      meta: { goals, productiveTime, struggles },
    });
    return res.json({ suggestions });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// streak recovery
export const recoveryPlan = async (req, res) => {
  try {
    const { habitId } = req.body;
    if (!mongoose.isValidObjectId(habitId)) {
      return res.status(400).json({ message: "A valid habitId is required" });
    }

    const habit = await Habit.findOne({
      _id: habitId,
      userId: req.user._id,
      isArchived: false,
    });
    if (!habit) {
      return res.status(404).json({ message: "Habit not found" });
    }

    const logs = await HabitLog.find({
      userId: req.user._id,
      habitId: habit._id,
      completeDate: { $lte: todayKey() },
    })
      .sort({ completeDate: -1 })
      .lean();
    const completedDates = new Set(logs.map((log) => log.completeDate));
    const latestCompletion = logs[0]?.completeDate || null;

    let previousStreak = 0;
    if (latestCompletion) {
      let cursor = new Date(`${latestCompletion}T00:00:00`);
      while (completedDates.has(toDateKey(cursor))) {
        previousStreak += 1;
        cursor = subDays(cursor, 1);
      }
    }

    const recentDays = lastNDays(14).map(toDateKey);
    const recentCompletions = recentDays.filter((day) =>
      completedDates.has(day),
    );
    const userMessage = `Create a practical 3-day recovery plan for this habit.
Habit: ${habit.name}
Description: ${habit.description || "Not provided"}
Category: ${habit.category}
Frequency: ${habit.frequency}
Target days: ${habit.targetDays}
Most recent completion: ${latestCompletion || "No completion history"}
Consecutive completions ending on that date: ${previousStreak}
Completions during the last 14 days: ${recentCompletions.length} (${recentCompletions.join(", ") || "none"})

Use only the supplied facts. Do not invent a reason for the missed days or claim a streak that is not supported by the data. Keep each day's action small and specific.`;

    const result = await chatCompletetion({
      system: SYSTEM_PROMPTS.recovery,
      user: userMessage,
    });
    if (!result.ok || !result.content) {
      return res.status(503).json({
        message: "The recovery plan service is currently unavailable",
      });
    }

    await AIInsight.create({
      userId: req.user._id,
      type: "recovery",
      content: result.content,
      meta: {
        habitId: habit._id,
        previousStreak,
        latestCompletion,
      },
    });

    return res.json({ content: result.content });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

export const chatAnalysis = async (req, res) => {
  try {
    const question =
      typeof req.body.question === "string" ? req.body.question.trim() : "";
    if (!question) {
      return res.status(400).json({ message: "A question is required" });
    }
    if (!isAiEnabled()) {
      return res.status(503).json({
        message:
          "Gemini is not configured. Set GEMINI_AI_KEY in backend/.env and restart the backend.",
      });
    }

    const days = lastNDays(30).map((date) => {
      const key = toDateKey(date);
      return { key, weekday: getDay(date) };
    });
    const dayKeys = days.map(({ key }) => key);
    const habits = await Habit.find({ userId: req.user._id }).lean();
    const logs = await HabitLog.find({
      userId: req.user._id,
      completeDate: { $gte: dayKeys[0], $lte: dayKeys[dayKeys.length - 1] },
      habitId: { $in: habits.map((habit) => habit._id) },
    }).lean();

    const logsByHabit = new Map();
    for (const log of logs) {
      const habitKey = String(log.habitId);
      if (!logsByHabit.has(habitKey)) logsByHabit.set(habitKey, []);
      logsByHabit.get(habitKey).push(log.completeDate);
    }

    const weekdayTotals = WEEKDAYS.map((day) => ({
      day,
      completions: 0,
      calendarDays: days.filter(({ weekday }) => WEEKDAYS[weekday] === day)
        .length,
      habitObservations: 0,
    }));
    const habitData = habits.map((habit) => {
      const completionDates = logsByHabit.get(String(habit._id)) || [];
      const completionWeekdayCounts = Array(7).fill(0);
      const createdDate = habit.createdAt
        ? toDateKey(new Date(habit.createdAt))
        : dayKeys[0];
      const observedDays = days.filter(({ key }) => key >= createdDate);
      for (const { weekday } of observedDays) {
        weekdayTotals[weekday].habitObservations += 1;
      }
      for (const dateKey of completionDates) {
        const weekday = getDay(new Date(`${dateKey}T00:00:00`));
        completionWeekdayCounts[weekday] += 1;
        weekdayTotals[weekday].completions += 1;
      }

      return {
        name: habit.name,
        category: habit.category,
        frequency: habit.frequency,
        targetDays: habit.targetDays,
        isArchived: habit.isArchived,
        totalCompletions: completionDates.length,
        completionDates,
        completionsByWeekday: WEEKDAYS.map((day, index) => ({
          day,
          completions: completionWeekdayCounts[index],
          observedDays: observedDays.filter(
            ({ weekday }) => WEEKDAYS[weekday] === day,
          ).length,
        })),
      };
    });

    const context = {
      period: { start: dayKeys[0], end: dayKeys[dayKeys.length - 1] },
      weekdayOrder: WEEKDAYS,
      totalHabits: habits.length,
      overallCompletionsByWeekday: weekdayTotals,
      habits: habitData,
    };
    const result = await chatCompletetion({
      system: SYSTEM_PROMPTS.chat,
      user: `Habit data for answering the user's question (JSON):\n${JSON.stringify(context)}\n\nUser question:\n${question}`,
    });
    if (!result.ok || !result.content) {
      return res.status(503).json({
        message:
          result.content ||
          "The chat analysis service is currently unavailable",
      });
    }

    await AIInsight.create({
      userId: req.user._id,
      type: "chat",
      content: result.content,
      meta: { question },
    });

    return res.json({ content: result.content });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

export const morningMotivation = async (req, res) => {
  try {
    const habits = await Habit.find({
      userId: req.user._id,
      isArchived: false,
    }).lean();
    const habitIds = habits.map((habit) => habit._id);
    const date = todayKey();
    const logs = habitIds.length
      ? await HabitLog.find({
          userId: req.user._id,
          habitId: { $in: habitIds },
          completeDate: date,
        }).lean()
      : [];
    const completedHabitIds = new Set(logs.map((log) => String(log.habitId)));
    const completedHabits = habits
      .filter((habit) => completedHabitIds.has(String(habit._id)))
      .map((habit) => habit.name);
    const remainingHabits = habits
      .filter((habit) => !completedHabitIds.has(String(habit._id)))
      .map((habit) => habit.name);
    const context = {
      name: req.user.name,
      date,
      completedHabits: completedHabits.length,
      totalHabits: habits.length,
      completedHabitNames: completedHabits,
      remainingHabitNames: remainingHabits,
    };

    const result = await chatCompletetion({
      system: SYSTEM_PROMPTS.morning,
      user: `Write today's personalized morning motivation using only this data (JSON):\n${JSON.stringify(context)}`,
      temperature: 0.8,
    });
    if (!result.ok || !result.content) {
      return res.status(503).json({
        message: "The morning motivation service is currently unavailable",
      });
    }

    await AIInsight.create({
      userId: req.user._id,
      type: "morning",
      content: result.content,
      meta: { date },
    });

    return res.json({ content: result.content });
  } catch (err) {
    return res.status(500).json({ message: err.message });
  }
};

import HabitLog from "../models/HabitLog.js";
import Habit from "../models/Habit.js";
import {
  todayKey,
  lastNDays,
  calcStreak,
  toDateKey,
} from "../utils/dateHelper.js";

export const markComplete = async (req, res) => {
  try {
    const { habitId, date } = req.body;
    const completeDate = date || todayKey();
    const habit = await Habit.findOne({
      _id: habitId,
      userId: req.user._id,
    });
    if (!habit) return res.status(404).json({ message: "Habit not found" });

    const log = await HabitLog.findOneAndUpdate(
      { userId: req.user._id, habitId, completeDate },
      { $setOnInsert: { userId: req.user._id, habitId, completeDate } },
      { upsert: true, new: true, runValidators: true },
    );

    res.status(201).json(log);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const unmarkComplete = async (req, res) => {
  try {
    const { habitId, date } = req.body;
    const completeDate = date || todayKey();
    await HabitLog.findOneAndDelete({
      userId: req.user._id,
      habitId,
      completeDate,
    });
    res.json({ message: "Unmarked" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const unmarkeComplete = unmarkComplete;

export const getToday = async (req, res) => {
  try {
    const logs = await HabitLog.find({
      userId: req.user._id,
      completeDate: todayKey(),
    });
    res.json(logs);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const getRange = async (req, res) => {
  try {
    const { start, end } = req.query;
    if (!start || !end) {
      return res.status(400).json({ message: "Start and end dates are required" });
    }

    const logs = await HabitLog.find({
      userId: req.user._id,
      completeDate: { $gte: start, $lte: end },
    });
    res.json(logs);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const getHeatmap = async (req, res) => {
  try {
    const days = lastNDays(90).map(toDateKey);
    const logs = await HabitLog.find({
      userId: req.user._id,
      completeDate: { $gte: days[0], $lte: days[days.length - 1] },
    });

    const counts = Object.fromEntries(days.map((day) => [day, 0]));
    for (const log of logs) {
      counts[log.completeDate] += 1;
    }

    res.json(days.map((date) => ({ date, count: counts[date] })));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const getAllStats = async (req, res) => {
  try {
    const days = lastNDays(30).map(toDateKey);
    const habits = await Habit.find({
      userId: req.user._id,
      isArchived: false,
    }).sort({ order: 1, createdAt: 1 });
    const logs = await HabitLog.find({
      userId: req.user._id,
      habitId: { $in: habits.map((habit) => habit._id) },
    }).sort({ completeDate: -1 });

    const logsByHabit = new Map();
    for (const log of logs) {
      const key = log.habitId.toString();
      const habitLogs = logsByHabit.get(key) || [];
      habitLogs.push(log);
      logsByHabit.set(key, habitLogs);
    }

    const perHabit = habits.map((habit) => {
      const habitLogs = logsByHabit.get(habit._id.toString()) || [];
      const completions30d = habitLogs.filter(
        (log) =>
          log.completeDate >= days[0] &&
          log.completeDate <= days[days.length - 1],
      ).length;
      const { current, longest } = calcStreak(
        habitLogs.map((log) => log.completeDate),
      );

      return {
        habitId: habit._id,
        name: habit.name,
        icon: habit.icon,
        color: habit.color,
        category: habit.category,
        completions30d,
        currentStreak: current,
        longestStreak: longest,
      };
    });

    res.json({ perHabit, days });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const getHabitsStats = async (req, res) => {
  try {
    const habit = await Habit.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!habit) return res.status(404).json({ message: "Habit not found" });

    const habitLogs = await HabitLog.find({
      userId: req.user._id,
      habitId: habit._id,
    }).sort({ completeDate: -1 });
    const days = lastNDays(30).map(toDateKey);
    const completions30d = habitLogs.filter(
      (log) =>
        log.completeDate >= days[0] &&
        log.completeDate <= days[days.length - 1],
    ).length;
    const { current, longest } = calcStreak(
      habitLogs.map((log) => log.completeDate),
    );

    res.json({
      habit,
      totalCompletions: habitLogs.length,
      currentStreak: current,
      longestStreak: longest,
      completionRate: Math.round((completions30d / days.length) * 100),
      monthly: {},
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

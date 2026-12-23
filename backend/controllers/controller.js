import Habit from "../models/Habit.js";
import HabitLog from "../models/HabitLog.js";

export const getHabits = async (req, res) => {
  try {
    const { includeArchived } = req.query;
    const filter = { userId: req.user._id };
    if (includeArchived !== "true") filter.isArchived = false;
    const habits = await Habit.find(filter).sort({ order: 1, createdAt: 1 });
    res.json(habits);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

export const createHabit = async (req, res) => {
  try {
    const { name, description, category, frequency, targetDays, color, icon } =
      req.body;
    if (!name)
      return res.status(400).json({ message: "Habit name is required" });
    const frequencies = {
      daily: "Daily",
      weekly: "Weekly",
      monthly: "Monthly",
    };
    const normalizedFrequency =
      typeof frequency === "string"
        ? frequencies[frequency.trim().toLowerCase()]
        : undefined;
    if (frequency !== undefined && !normalizedFrequency) {
      return res
        .status(400)
        .json({ message: "Frequency must be Daily, Weekly, or Monthly" });
    }
    const count = await Habit.countDocuments({ userId: req.user._id });
    const habit = await Habit.create({
      userId: req.user._id,
      name,
      description,
      category,
      frequency: normalizedFrequency,
      targetDays,
      color,
      icon,
      order: count,
    });
    res.status(201).json(habit);
  } catch (err) {
    const statusCode = err.name === "ValidationError" ? 400 : 500;
    res.status(statusCode).json({ message: err.message });
  }
};

//update habit
export const updateHabit = async (req, res) => {
  try {
    const habit = await Habit.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!habit) return res.status(404).json({ message: "Habit not found" });

    const fields = [
      "name",
      "description",
      "category",
      "targetDays",
      "color",
      "icon",
      "order",
    ];
    for (const f of fields) {
      if (req.body[f] !== undefined) {
        habit[f] = req.body[f];
      }
    }
    if (req.body.frequency !== undefined) {
      const frequencies = {
        daily: "Daily",
        weekly: "Weekly",
        monthly: "Monthly",
      };
      const frequency =
        typeof req.body.frequency === "string"
          ? frequencies[req.body.frequency.trim().toLowerCase()]
          : undefined;
      if (!frequency) {
        return res
          .status(400)
          .json({ message: "Frequency must be Daily, Weekly, or Monthly" });
      }
      habit.frequency = frequency;
    }
    await habit.save();
    res.json(habit);
  } catch (err) {
    const statusCode = err.name === "ValidationError" ? 400 : 500;
    res.status(statusCode).json({ message: err.message });
  }
};

// delete habit
export const deleteHabit = async (req, res) => {
  try {
    const habit = await Habit.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!habit) return res.status(404).json({ message: "Habit not found" });
    await HabitLog.deleteMany({ habitId: habit._id, userId: req.user._id });
    res.json({ message: "Habit deleted successfully" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
//archive habit
export const archiveHabit = async (req, res) => {
  try {
    const habit = await Habit.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!habit) return res.status(404).json({ message: "Habit not found" });
    habit.isArchived = !habit.isArchived;
    await habit.save();
    res.json(habit);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

//reorder habits
export const reorderHabits = async (req, res) => {
  try {
    const { order } = req.body; // array of habit ids
    if (!Array.isArray(order))
      return res.status(400).json({ message: "Order must be an array" });
    await Promise.all(
      order.map(async (id, index) => {
        await Habit.updateOne(
          { _id: id, userId: req.user._id },
          { order: index },
        );
      }),
    );
    res.json({ message: "Habits reordered successfully" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

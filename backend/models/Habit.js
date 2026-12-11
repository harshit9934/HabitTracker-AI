import mongoose from "mongoose";

const CATEGORIES = [
  "Health",
  "Fitness",
  "Productivity",
  "Learning",
  "Hobby",
  "Other",
  "Creative",
  "Mindfulness",
  "Social",
  "Financial",
  "Spiritual",
  "Environmental",
  "Personal Development",
  "Career",
  "Travel",
  "Family",
  "Community Service",
  "Self-Care",
  "Entertainment",
];

// create schema itself
const habitSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    category: { type: String, enum: CATEGORIES, default: "Other" },
    frequency: {
      type: String,
      enum: ["Daily", "Weekly", "Monthly"],
      default: "Daily",
    },
    targetDays: { type: Number, default: 7, min: 1, max: 365 },
    color: { type: String, default: "#6366f1" },
    icon: { type: String, default: "😄" },
    isArchived: { type: Boolean, default: false },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const HABIT_CATEGORIES = CATEGORIES;
export default mongoose.model("Habit", habitSchema);

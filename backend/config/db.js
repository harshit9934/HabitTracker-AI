import mongoose from "mongoose";
export const connectDB = async () => {
  try {
    const uri = process.env.MONGO_URI;
    if (!uri)
      throw new Error("MONGO_URI is not defined in environment variables");
    const conn = await mongoose.connect(uri);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error("Error connecting to MongoDB:", error);
    process.exit(1);
  }
};

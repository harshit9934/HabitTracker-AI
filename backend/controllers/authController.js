import jwt from "jsonwebtoken";
import User from "../models/user.js";
//sign token function that take  user ID , sign a JWT with   our JWT secret and sets it to expire in 30 days .
const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: "30d",
  });

//extract  name , email , pass from the requested body and validate the provider . if  pass is shorter than six  char it  return  404  with clears   error mssg
export const registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: "Please provide all fields" });
    }
    if (password.length < 6) {
      return res
        .status(400)
        .json({ message: "Password must be at least 6 characters" });
    }
    const exists = await User.findOne({ email: email.toLowerCase() });
    if (exists) {
      return res.status(400).json({ message: "User already exists" });
    }
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      password,
      avatar: name.charAt(0).toUpperCase(),
    });
    const token = signToken(user._id);
    res.status(201).json({ token, user });
  } catch (error) {
    res.status(500).json({ message: "Error registering user" });
  }
};

// login user function that takes email and password from the request body , checks if the user exists and if the password is correct . If both are valid , it generates a JWT token and returns it along with the user data
export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: "Please provide all fields" });
    }
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid credentials" });
    }
    const token = signToken(user._id);
    res.json({ token, user });
  } catch (error) {
    res.status(500).json({ message: "Error logging in user" });
  }
};

export const me = async (req, res) => {
  res.json({ user: req.user });
};

//  making  update user function that takes the user ID from the request params and the updated data from the request body. It finds the user by ID, updates the fields if they are provided, saves the user, and returns the updated user data

export const updateProfile = async (req, res) => {
  try {
    const { name, morningMotivation } = req.body;
    const user = await User.findById(req.user._id);
    if (name !== undefined) {
      user.name = name;
      user.avatar = name.charAt(0).toUpperCase();
    }
    if (morningMotivation !== undefined) {
      user.morningMotivation = morningMotivation;
    }
    await user.save();
    res.json({ user });
  } catch (error) {
    res.status(500).json({ message: "Error updating profile" });
  }
};

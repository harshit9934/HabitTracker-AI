import mongoose from "mongoose";
import bcrypt from "bcryptjs";

// then we define our user schema with the fields we need : name , email , password
const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: { type: String, required: true, minlength: 6 },
    avatar: { type: String, default: "" },
    morningMotivation: { type: String, default: "" },
  },
  { timestamps: true },
);

//pre-save hook to hash the password before saving the user document
userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});
// instance method to compare the entered password with the hashed password in the database
userSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

//finally we add a toJson method to make  sure the pass  hash is never  sent to client  by accident  , even if someone  forhet to filter the user object  and export the model
userSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

export default mongoose.model("User", userSchema);

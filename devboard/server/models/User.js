const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    password: {
      type: String,
      required: function () {
        return !this.githubId && !this.googleId;
      },
      minlength: 6,
    },
    avatar: { type: String, default: "" },
    githubId: { type: String, default: "", index: true },
    googleId: { type: String, default: "", index: true },
    githubUsername: { type: String, default: "" },
    headline: { type: String, default: "", trim: true, maxlength: 120 },
    bio: { type: String, default: "", trim: true, maxlength: 320 },
    college: { type: String, default: "", trim: true, maxlength: 120 },
    branch: { type: String, default: "", trim: true, maxlength: 80 },
    graduationYear: { type: String, default: "", trim: true, maxlength: 16 },
    skills: [{ type: String, trim: true }],
    leetcodeUsername: { type: String, default: "", trim: true, maxlength: 80 },
    linkedinUrl: {
      type: String,
      default: "",
      trim: true,
      validate: {
        validator: (value) => !value || /^https?:\/\//i.test(value),
        message: "LinkedIn URL must start with http:// or https://",
      },
    },
    portfolioUrl: {
      type: String,
      default: "",
      trim: true,
      validate: {
        validator: (value) => !value || /^https?:\/\//i.test(value),
        message: "Portfolio URL must start with http:// or https://",
      },
    },
    tokenVersion: { type: Number, default: 0 },
    webhookUrl: { type: String, default: "" },
    apiTokenHash: { type: String, default: "" },
    apiTokenPrefix: { type: String, default: "" },
    shareToken: { type: String, default: null },
    shareIntakeEnabled: { type: Boolean, default: false },
  },
  { timestamps: true }
);

userSchema.pre("save", async function (next) {
  if (typeof this.email === "string") {
    this.email = this.email.trim().toLowerCase();
  }

  if (!this.isModified("password") || !this.password) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  if (!this.password || !enteredPassword) return false;
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model("User", userSchema);

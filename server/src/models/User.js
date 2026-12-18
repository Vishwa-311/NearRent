import mongoose from 'mongoose';
import { hideFields } from '../utils/toJSON.js';
import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 10;

// One account type for everyone: any user can rent items AND list their own.
// `role: 'admin'` is reserved for moderation features later.
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [60, 'Name must be at most 60 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true, // creates a unique index; duplicates raise error code 11000
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Email is not valid'],
    },
    // Accounts created with Google have no password; everyone else needs one.
    password: {
      type: String,
      required: [
        // hasPassword states directly whether this account uses a password.
        function passwordRequired() {
          return this.hasPassword !== false;
        },
        'Password is required',
      ],
      minlength: [8, 'Password must be at least 8 characters'],
      select: false, // never returned by queries unless explicitly requested
    },
    // Set when the account signs in with Google (the token's `sub`). Sparse, so the
    // unique index ignores the many accounts that don't have one.
    googleId: { type: String, unique: true, sparse: true, select: false },
    // Lets the profile page hide "Change password" for Google-only accounts
    // (the password itself is never sent to the client).
    hasPassword: { type: Boolean, default: true },
    role: {
      type: String,
      enum: ['user', 'admin'],
      default: 'user',
    },
    phone: { type: String, trim: true, maxlength: 20 },
    city: { type: String, trim: true, maxlength: 60 },
    bio: { type: String, trim: true, maxlength: 500 },
    avatarUrl: { type: String, trim: true },
    // Bumped on every password change. Each JWT carries the version it was
    // issued with; a mismatch means "issued before the last password change",
    // so stolen tokens die as soon as the owner changes their password.
    tokenVersion: { type: Number, default: 0 },
  },
  { timestamps: true } // adds createdAt / updatedAt
);

// Hash the password whenever it is set or changed, right before saving.
// Plain-text passwords never reach the database.
userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, SALT_ROUNDS);
});

// Instance method: user.comparePassword('plain') -> true/false
userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

// Strip private fields whenever a user is converted to JSON (e.g. res.json(user)).
userSchema.set('toJSON', hideFields('password', 'tokenVersion', 'googleId'));

export const User = mongoose.model('User', userSchema);

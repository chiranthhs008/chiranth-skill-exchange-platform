const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const skillOfferedSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true, default: 'General' },
    level: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced', 'expert'],
      default: 'intermediate',
    },
    description: { type: String, trim: true, default: '' },
  },
  { _id: true }
);

const skillRequestedSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true, default: 'General' },
    level: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced', 'expert'],
      default: 'beginner',
    },
  },
  { _id: true }
);

const availabilitySlotSchema = new mongoose.Schema(
  {
    day: {
      type: String,
      enum: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
      required: true,
    },
    slots: {
      type: [String],
      enum: ['morning', 'afternoon', 'evening'],
      default: [],
    },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, minlength: 6, select: false },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    bio: { type: String, trim: true, maxlength: 500, default: '' },
    location: { type: String, trim: true, maxlength: 100, default: 'Remote' },
    avatarUrl: { type: String, trim: true, default: '' },
    skillsOffered: { type: [skillOfferedSchema], default: [] },
    skillsRequested: { type: [skillRequestedSchema], default: [] },
    availability: { type: [availabilitySlotSchema], default: [] },
    timeCredits: { type: Number, default: 3, min: 0 },
    totalHoursTaught: { type: Number, default: 0, min: 0 },
    totalHoursLearned: { type: Number, default: 0, min: 0 },
    averageRating: { type: Number, default: 0, min: 0, max: 5 },
    totalReviews: { type: Number, default: 0, min: 0 },
    isOnline: { type: Boolean, default: false },
  },
  { timestamps: true }
);

userSchema.index({ 'skillsOffered.name': 'text', 'skillsRequested.name': 'text', name: 'text', bio: 'text' });

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.toJSON = function toJSON() {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

module.exports = mongoose.model('User', userSchema);

const mongoose = require('mongoose');

const sessionSchema = new mongoose.Schema(
  {
    exchangeRequest: { type: mongoose.Schema.Types.ObjectId, ref: 'ExchangeRequest' },
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    learner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    scheduledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    skillTopic: { type: String, required: true, trim: true },
    scheduledAt: { type: Date, required: true },
    durationHours: { type: Number, required: true, default: 1, min: 0.5, max: 4 },
    meetingLink: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, maxlength: 500, default: '' },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'completed', 'cancelled'],
      default: 'pending',
    },
    creditsTransferred: { type: Boolean, default: false },
    completedAt: { type: Date },
  },
  { timestamps: true }
);

sessionSchema.index({ teacher: 1, learner: 1, scheduledAt: 1 });

module.exports = mongoose.model('Session', sessionSchema);

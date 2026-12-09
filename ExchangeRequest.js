const mongoose = require('mongoose');

const exchangeRequestSchema = new mongoose.Schema(
  {
    requester: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    offeredSkill: { type: String, required: true, trim: true },
    requestedSkill: { type: String, required: true, trim: true },
    message: { type: String, trim: true, maxlength: 500, default: '' },
    status: {
      type: String,
      enum: ['pending', 'accepted', 'declined', 'cancelled'],
      default: 'pending',
    },
    respondedAt: { type: Date },
  },
  { timestamps: true }
);

exchangeRequestSchema.index({ requester: 1, recipient: 1, status: 1 });

module.exports = mongoose.model('ExchangeRequest', exchangeRequestSchema);

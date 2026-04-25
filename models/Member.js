const mongoose = require('mongoose');

const feeHistorySchema = new mongoose.Schema({
  amount: { type: Number, required: true },
  paidDate: { type: Date, default: Date.now },
  paymentType: {
    type: String,
    enum: ['UPI', 'Cash', 'Card', 'Online Transfer', 'Cheque'],
    required: true
  },
  subscriptionMonths: { type: Number, enum: [1, 3, 6, 12], required: true },
  nextDueDate: { type: Date, required: true },
  transactionId: { type: String, default: '' },
  notes: { type: String, default: '' }
}, { timestamps: true });

const memberSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  address: { type: String, required: true, trim: true },
  phone: { type: String, trim: true, default: '' },
  weight: { type: Number, default: null },   // kg
  height: { type: Number, default: null },   // cm
  joiningDate: { type: Date, default: Date.now },
  subscriptionType: { type: Number, enum: [1, 3, 6, 12], required: true },
  lastFeesPaidDate: { type: Date, default: null },
  nextDueDate: { type: Date, required: true },
  paymentType: {
    type: String,
    enum: ['UPI', 'Cash', 'Card', 'Online Transfer', 'Cheque'],
    required: true
  },
  feeAmount: { type: Number, default: 0 },
  feeHistory: [feeHistorySchema],
  hasPersonalTrainer: { type: Boolean, default: false },
  personalTrainerName: { type: String, default: '' },
  isActive: { type: Boolean, default: true },
  // reminder flags (reset after renewal)
  reminder1Sent: { type: Boolean, default: false },  // 2-day reminder
  reminder2Sent: { type: Boolean, default: false },  // 1-day reminder
  profilePhoto: { type: String, default: '' }
}, { timestamps: true });

// Indexes for search performance
memberSchema.index({ name: 'text', email: 'text', phone: 'text' });
memberSchema.index({ nextDueDate: 1 });
memberSchema.index({ isActive: 1 });

module.exports = mongoose.model('Member', memberSchema);

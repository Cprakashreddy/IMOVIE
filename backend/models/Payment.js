import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    paymentReference: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    utrNumber: {
      type: String,
      trim: true,
      uppercase: true,
      // Do NOT set default: null — partialFilterExpression only indexes string values
    },
    amountInInr: {
      type: Number,
      required: true,
      min: 1,
    },
    currency: {
      type: String,
      default: 'INR',
    },
    paymentMethod: {
      type: String,
      default: 'UPI_QR',
    },
    status: {
      type: String,
      enum: ['PENDING', 'UNDER_VERIFICATION', 'VERIFIED', 'REJECTED', 'EXPIRED'],
      default: 'PENDING',
      index: true,
    },
    submittedAt: {
      type: Date,
      default: null,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      default: null,
    },
    isLateConflict: {
      type: Boolean,
      default: false,
    },
    refundId: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

// Prevent duplicate UTR submissions while allowing multiple PENDING payments without a UTR
paymentSchema.index(
  { utrNumber: 1 },
  {
    unique: true,
    partialFilterExpression: { utrNumber: { $type: 'string' } },
  }
);

const Payment = mongoose.model('Payment', paymentSchema);
export default Payment;

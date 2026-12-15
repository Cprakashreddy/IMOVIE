import 'dotenv/config';
import mongoose from 'mongoose';
import Payment from '../models/Payment.js';

const STATUS_MAP = {
  CREATED: 'PENDING',
  CAPTURED: 'VERIFIED',
  FAILED: 'REJECTED',
  REFUNDED: 'REJECTED',
};

export const runPaymentMigration = async (mongoUri) => {
  const uri = mongoUri || process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is required to run migration.');
  }

  await mongoose.connect(uri);
  const collection = mongoose.connection.db.collection('payments');

  console.log(`Connected to ${mongoose.connection.host}/${mongoose.connection.name}`);

  // 1. Inspect and drop obsolete Razorpay indexes safely
  const existingIndexes = await collection.indexes();
  const obsoleteIndexes = ['razorpayPaymentId_1', 'razorpayOrderId_1'];

  for (const idxName of obsoleteIndexes) {
    if (existingIndexes.some((idx) => idx.name === idxName)) {
      await collection.dropIndex(idxName);
      console.log(`Dropped obsolete index: ${idxName}`);
    }
  }

  // 2. Non-destructively migrate existing Payment documents in place
  const docs = await collection.find({}).toArray();
  let migratedCount = 0;

  for (const doc of docs) {
    const setFields = {};
    const unsetFields = {};

    if (!doc.paymentReference) {
      setFields.paymentReference =
        doc.razorpayOrderId || `UPI-MIG-${String(doc._id).slice(-6).toUpperCase()}`;
    }

    if (doc.amountInInr === undefined && doc.amountInPaise !== undefined) {
      setFields.amountInInr = Math.round(doc.amountInPaise / 100);
    }

    if (STATUS_MAP[doc.status]) {
      setFields.status = STATUS_MAP[doc.status];
    }

    if (doc.razorpayPaymentId && typeof doc.razorpayPaymentId === 'string' && !doc.utrNumber) {
      setFields.utrNumber = doc.razorpayPaymentId.toUpperCase();
    }

    // Remove obsolete Razorpay fields without deleting the Payment record
    for (const oldKey of [
      'razorpayOrderId',
      'razorpayPaymentId',
      'razorpaySignature',
      'amountInPaise',
      'webhookEvents',
      'failureReason',
    ]) {
      if (oldKey in doc) {
        unsetFields[oldKey] = '';
      }
    }

    if (Object.keys(setFields).length > 0 || Object.keys(unsetFields).length > 0) {
      const updateOp = {};
      if (Object.keys(setFields).length > 0) updateOp.$set = setFields;
      if (Object.keys(unsetFields).length > 0) updateOp.$unset = unsetFields;
      await collection.updateOne({ _id: doc._id }, updateOp);
      migratedCount++;
    }
  }

  // 3. Ensure new partial unique index on utrNumber & paymentReference
  await Payment.syncIndexes();
  console.log(`Migration complete. Inspected ${docs.length} record(s), updated ${migratedCount} record(s).`);

  await mongoose.disconnect();
};

if (process.argv[1] && process.argv[1].endsWith('migratePayments.js')) {
  runPaymentMigration()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}

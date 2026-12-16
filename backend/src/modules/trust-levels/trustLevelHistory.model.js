import mongoose from 'mongoose';
const schema = new mongoose.Schema({ userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true }, customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true, index: true }, previousLevel: { type: String, enum: ['Bronze','Silver','Gold'], required: true }, newLevel: { type: String, enum: ['Bronze','Silver','Gold'], required: true }, changedAt: { type: Date, default: Date.now } }, { timestamps: false });
schema.index({ userId: 1, customerId: 1, changedAt: -1 });
export default mongoose.models.TrustLevelHistory || mongoose.model('TrustLevelHistory', schema);

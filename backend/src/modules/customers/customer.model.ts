import { Schema, model, models, type InferSchemaType, type Model } from 'mongoose';

const customerSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' },
  emailNormalized: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  displayName: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
  status: { type: String, enum: ['active', 'disabled'], default: 'active', required: true },
  emailVerifiedAt: { type: Date },
  passwordChangedAt: { type: Date },
  lastLoginAt: { type: Date },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });

customerSchema.index({ shopId: 1, emailNormalized: 1 }, { unique: true, name: 'unique_customer_email_per_shop' });
customerSchema.index({ shopId: 1, status: 1, createdAt: -1 }, { name: 'customers_by_shop_status' });

export type Customer = InferSchemaType<typeof customerSchema>;
export const CustomerModel = (models.Customer as Model<Customer> | undefined) ?? model<Customer>('Customer', customerSchema);

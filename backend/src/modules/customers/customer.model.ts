import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

const { models } = mongoose;

const savedAddressSchema = new Schema({
  label: { type: String, required: true, trim: true, maxlength: 40 },
  recipientName: { type: String, required: true, trim: true, maxlength: 120 },
  phone: { type: String, required: true, trim: true, maxlength: 20 },
  line1: { type: String, required: true, trim: true, maxlength: 200 },
  line2: { type: String, trim: true, maxlength: 200 },
  city: { type: String, required: true, trim: true, maxlength: 100 },
  state: { type: String, required: true, trim: true, maxlength: 100 },
  postalCode: { type: String, required: true, trim: true, match: /^\d{6}$/ },
  countryCode: { type: String, enum: ['IN'], default: 'IN', required: true },
  isDefault: { type: Boolean, default: false, required: true },
}, { _id: true, strict: 'throw' });

const customerSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' },
  emailNormalized: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  displayName: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
  status: { type: String, enum: ['active', 'disabled'], default: 'active', required: true },
  emailVerifiedAt: { type: Date },
  passwordChangedAt: { type: Date },
  lastLoginAt: { type: Date },
  phone: { type: String, trim: true, maxlength: 20 },
  savedAddresses: { type: [savedAddressSchema], default: [] },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });

customerSchema.index({ shopId: 1, emailNormalized: 1 }, { unique: true, name: 'unique_customer_email_per_shop' });
customerSchema.index({ shopId: 1, status: 1, createdAt: -1 }, { name: 'customers_by_shop_status' });
customerSchema.index({ shopId: 1, displayName: 1, _id: 1 }, { name: 'customer_directory_name' });
customerSchema.index({ shopId: 1, createdAt: -1, _id: -1 }, { name: 'customer_registration_reports' });

export type Customer = InferSchemaType<typeof customerSchema>;
export const CustomerModel = (models.Customer as Model<Customer> | undefined) ?? model<Customer>('Customer', customerSchema);

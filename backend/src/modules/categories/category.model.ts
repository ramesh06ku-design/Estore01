import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

const { models } = mongoose;
const categorySchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  slug: { type: String, required: true, lowercase: true, trim: true },
  description: { type: String, maxlength: 2000 },
  parentId: { type: Schema.Types.ObjectId, ref: 'Category' },
  imageMediaId: { type: Schema.Types.ObjectId, ref: 'MediaAsset' },
  status: { type: String, enum: ['active', 'archived'], default: 'active' },
  sortOrder: { type: Number, default: 0 },
}, { timestamps: true, strict: 'throw' });
categorySchema.index({ shopId: 1, slug: 1 }, { unique: true, name: 'unique_category_slug_per_shop' });
categorySchema.index({ shopId: 1, status: 1, parentId: 1, sortOrder: 1, _id: 1 }, { name: 'category_storefront_tree' });
export type Category = InferSchemaType<typeof categorySchema>;
export const CategoryModel = (models.Category as Model<Category> | undefined) ?? model<Category>('Category', categorySchema);

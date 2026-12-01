import mongoose, { Schema, model, type InferSchemaType, type Model } from 'mongoose';

const { models } = mongoose;
const optionSchema = new Schema({ name: { type: String, required: true }, values: { type: [String], required: true } }, { _id: false });
const productSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' },
  name: { type: String, required: true, trim: true, maxlength: 200 }, slug: { type: String, required: true, lowercase: true },
  description: { type: String, maxlength: 20000 }, shortDescription: { type: String, maxlength: 500 },
  categoryIds: { type: [Schema.Types.ObjectId], ref: 'Category', default: [] }, brand: { type: String, maxlength: 120 },
  productType: { type: String, enum: ['simple', 'variable'], default: 'simple' }, status: { type: String, enum: ['draft', 'published', 'unpublished', 'archived'], default: 'draft' },
  basePricePaise: { type: Number, required: true, min: 0 }, compareAtPricePaise: { type: Number, min: 0 }, sku: { type: String, trim: true, uppercase: true },
  options: { type: [optionSchema], default: [] }, seoTitle: { type: String, maxlength: 200 }, seoDescription: { type: String, maxlength: 500 },
  tags: { type: [String], default: [] }, publishedAt: { type: Date }, archivedAt: { type: Date },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });
productSchema.index({ shopId: 1, slug: 1 }, { unique: true, name: 'unique_product_slug_per_shop' });
productSchema.index({ shopId: 1, status: 1, createdAt: -1, _id: -1 }, { name: 'product_admin_list' });
productSchema.index({ shopId: 1, status: 1, categoryIds: 1, basePricePaise: 1, _id: 1 }, { name: 'product_storefront_filters' });
productSchema.index({ name: 'text', tags: 'text', brand: 'text', shortDescription: 'text' }, { name: 'product_search_text', weights: { name: 10, tags: 5, brand: 3 } });
export type Product = InferSchemaType<typeof productSchema>;
export const ProductModel = (models.Product as Model<Product> | undefined) ?? model<Product>('Product', productSchema);

const variantSchema = new Schema({
  shopId: { type: Schema.Types.ObjectId, required: true, ref: 'Shop' }, productId: { type: Schema.Types.ObjectId, required: true, ref: 'Product' },
  sku: { type: String, required: true, uppercase: true, trim: true }, optionValues: { type: Map, of: String, required: true },
  combinationKey: { type: String, required: true }, pricePaise: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ['active', 'disabled'], default: 'active' }, mediaIds: { type: [Schema.Types.ObjectId], ref: 'MediaAsset', default: [] },
}, { timestamps: true, strict: 'throw' });
variantSchema.index({ shopId: 1, sku: 1 }, { unique: true, name: 'unique_variant_sku_per_shop' });
variantSchema.index({ shopId: 1, productId: 1, combinationKey: 1 }, { unique: true, name: 'unique_variant_combination' });
export type ProductVariant = InferSchemaType<typeof variantSchema>;
export const ProductVariantModel = (models.ProductVariant as Model<ProductVariant> | undefined) ?? model<ProductVariant>('ProductVariant', variantSchema);

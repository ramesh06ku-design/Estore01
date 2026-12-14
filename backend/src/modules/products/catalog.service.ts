/* eslint-disable @typescript-eslint/consistent-type-imports -- compact legacy service uses one inline model type */
import {
  OrderModel,
  OrderReservationModel,
} from '../orders/order.model.js';
import mongoose, { Types, type FilterQuery, type SortOrder } from 'mongoose';
import { AppError } from '../../common/errors/app-error.js';
import { env } from '../../config/env.js';
import { recordAuditEvent, type AuditContext } from '../audit/audit.service.js';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { CategoryModel } from '../categories/category.model.js';
import { InventoryItemModel, InventoryMovementModel } from '../inventory/inventory.model.js';
import { claimPublishedProduct, getEntitlements, releasePublishedProduct } from '../plans/entitlement.service.js';
import { ProductModel, ProductVariantModel, type Product } from './product.model.js';
import { MediaAssetModel } from '../media/media.model.js';
import { queueResourceMediaCleanup } from '../media/cleanup.service.js';
import { claimSku, releaseSku, SkuClaimModel } from './sku-claim.model.js';
import type { InventoryAdjustmentInput, InventoryListInput, ProductListInput, ProductPatchInput, ProductWriteInput, VariantInput, VariantPatchInput } from './product.validation.js';

async function validateCategories(shopId:string,ids:string[]){if(ids.length&&await CategoryModel.countDocuments({_id:{$in:ids},shopId,status:'active'})!==new Set(ids).size)throw new AppError(400,'Invalid cross-shop or archived category','INVALID_PRODUCT_CATEGORY');}
function combination(options:Record<string,string>){return Object.entries(options).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>`${k}=${v}`).join('|').toLowerCase();}
function validateOptions(product:Product,values:Record<string,string>){for(const[name,value]of Object.entries(values)){const def=product.options.find(o=>o.name===name);if(!def||!def.values.includes(value))throw new AppError(400,'Variant option does not match product options','INVALID_VARIANT_OPTIONS');}if(Object.keys(values).length!==product.options.length)throw new AppError(400,'Every product option is required','INVALID_VARIANT_OPTIONS');}
function escapeRegex(value:string){return value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}

export const catalogService={
    async deletePermanently(
  shopId: string,
  id: string,
  actor: AuthPrincipal,
  audit: AuditContext
) {
  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const product = await ProductModel.findOne({
        _id: id,
        shopId,
      }).session(session);

      if (!product) {
        throw new AppError(
          404,
          'Product not found',
          'PRODUCT_NOT_FOUND'
        );
      }

      if (product.status !== 'archived') {
        throw new AppError(
          409,
          'Archive the product before permanently deleting it',
          'PRODUCT_ARCHIVE_REQUIRED'
        );
      }

      const existingOrder = await OrderModel.exists({
        shopId,
        'lines.productId': id,
      }).session(session);

      if (existingOrder) {
        throw new AppError(
          409,
          'Product has order history and must remain archived',
          'PRODUCT_HAS_ORDERS'
        );
      }

      const reservation = await OrderReservationModel.exists({
        shopId,
        productId: id,
      }).session(session);

      const inventoryHistory = await InventoryMovementModel.exists({
        shopId,
        productId: id,
      }).session(session);

      const existingStock = await InventoryItemModel.exists({
        shopId,
        productId: id,
        $or: [
          { stockOnHand: { $gt: 0 } },
          { reservedStock: { $gt: 0 } },
          { damagedStock: { $gt: 0 } },
          { nonResellableStock: { $gt: 0 } },
        ],
      }).session(session);

      if (reservation || inventoryHistory || existingStock) {
        throw new AppError(
          409,
          'Product has stock, inventory history or reservations and must remain archived',
          'PRODUCT_HAS_INVENTORY_HISTORY'
        );
      }

      const queuedImages = await queueResourceMediaCleanup(
        shopId,
        'product',
        id,
        session
      );

      const variants = await ProductVariantModel.find({
        shopId,
        productId: id,
      }).select('_id').session(session).lean();

      await SkuClaimModel.deleteMany({
        shopId,
        $or: [
          {
            resourceType: 'product',
            resourceId: id,
          },
          {
            resourceType: 'variant',
            resourceId: {
              $in: variants.map(variant => variant._id),
            },
          },
        ],
      }).session(session);

      await ProductVariantModel.deleteMany({
        shopId,
        productId: id,
      }).session(session);

      await InventoryItemModel.deleteMany({
        shopId,
        productId: id,
      }).session(session);

      await ProductModel.deleteOne({
        _id: id,
        shopId,
        status: 'archived',
      }).session(session);

      await recordAuditEvent({
        ...audit,
        actor,
        shopId,
        action: 'product.permanently_deleted',
        targetType: 'product',
        targetId: id,
        metadata: { queuedImages },
      }, session);
    });

    return {
      message: 'Product deleted. Image cleanup queued.',
    };
  } finally {
    await session.endSession();
  }
},
 async create(shopId:string,input:ProductWriteInput,actor:AuthPrincipal,audit:AuditContext){await validateCategories(shopId,input.categoryIds);const session=await mongoose.startSession();try{let product!:InstanceType<typeof ProductModel>;await session.withTransaction(async()=>{const created=await ProductModel.create([{...input,shopId,status:'draft'}],{session});product=created[0]!;if(input.sku)await claimSku(shopId,input.sku,'product',product.id,session);await InventoryItemModel.create([{shopId,productId:product._id}],{session});await recordAuditEvent({...audit,actor,shopId,action:'product.created',targetType:'product',targetId:product.id},session);});return product;}finally{await session.endSession();}},
 async update(shopId:string,id:string,input:ProductPatchInput,actor:AuthPrincipal,audit:AuditContext){if(input.categoryIds)await validateCategories(shopId,input.categoryIds);const session=await mongoose.startSession();try{let product!:InstanceType<typeof ProductModel>;await session.withTransaction(async()=>{const found=await ProductModel.findOne({_id:id,shopId,status:{$ne:'archived'}}).session(session);if(!found)throw new AppError(404,'Product not found','PRODUCT_NOT_FOUND');if(input.sku&&input.sku.toUpperCase()!==found.sku){if(found.sku)await releaseSku(shopId,'product',id,session);await claimSku(shopId,input.sku,'product',id,session);}found.set(input);await found.save({session});await recordAuditEvent({...audit,actor,shopId,action:'product.updated',targetType:'product',targetId:id},session);product=found;});return product;}finally{await session.endSession();}},
 async transition(shopId:string,id:string,target:'published'|'unpublished'|'archived',actor:AuthPrincipal,audit:AuditContext){const session=await mongoose.startSession();try{let result!:InstanceType<typeof ProductModel>;await session.withTransaction(async()=>{const p=await ProductModel.findOne({_id:id,shopId}).session(session);if(!p||p.status==='archived')throw new AppError(404,'Product not found','PRODUCT_NOT_FOUND');if(target==='published'&&p.status!=='published'){const plan=await getEntitlements(shopId);await claimPublishedProduct(shopId,plan.limits!.publishedProducts,session);p.publishedAt=new Date();}if(p.status==='published'&&target!=='published')await releasePublishedProduct(shopId,session);if(target==='archived'){if(p.sku)await releaseSku(shopId,'product',id,session);const variants=await ProductVariantModel.find({shopId,productId:id,status:'active'}).select('_id').session(session).lean();await SkuClaimModel.deleteMany({shopId,resourceType:'variant',resourceId:{$in:variants.map(v=>v._id)}}).session(session);await ProductVariantModel.updateMany({shopId,productId:id},{$set:{status:'disabled'}},{session});p.archivedAt=new Date();}p.status=target;await p.save({session});await recordAuditEvent({...audit,actor,shopId,action:`product.${target}`,targetType:'product',targetId:id},session);result=p;});return result;}finally{await session.endSession();}},
 async addVariant(shopId:string,productId:string,input:VariantInput,actor:AuthPrincipal,audit:AuditContext){const product=await ProductModel.findOne({_id:productId,shopId,status:{$ne:'archived'}}).lean();if(!product)throw new AppError(404,'Product not found','PRODUCT_NOT_FOUND');if(product.productType!=='variable')throw new AppError(400,'Variable product required','INVALID_PRODUCT_TYPE');validateOptions(product,input.optionValues);const plan=await getEntitlements(shopId);if(await ProductVariantModel.countDocuments({shopId,productId,status:'active'})>=Math.min(plan.limits!.variantsPerProduct,env.MAX_VARIANTS_PER_PRODUCT))throw new AppError(409,'Variant limit reached','VARIANT_LIMIT_EXCEEDED');const session=await mongoose.startSession();try{let variant!:InstanceType<typeof ProductVariantModel>;await session.withTransaction(async()=>{const created=await ProductVariantModel.create([{shopId,productId,sku:input.sku,optionValues:input.optionValues,combinationKey:combination(input.optionValues),pricePaise:input.pricePaise}],{session});variant=created[0]!;await claimSku(shopId,input.sku,'variant',variant.id,session);await InventoryItemModel.create([{shopId,productId,variantId:variant._id,stockOnHand:input.initialStock,lowStockThreshold:input.lowStockThreshold}],{session});await recordAuditEvent({...audit,actor,shopId,action:'variant.created',targetType:'product_variant',targetId:variant.id},session);});return variant;}finally{await session.endSession();}},
 async updateVariant(shopId:string,productId:string,variantId:string,input:VariantPatchInput,actor:AuthPrincipal,audit:AuditContext){const session=await mongoose.startSession();try{let result!:InstanceType<typeof ProductVariantModel>;await session.withTransaction(async()=>{const product=await ProductModel.findOne({_id:productId,shopId,status:{$ne:'archived'}}).session(session).lean();if(!product)throw new AppError(404,'Product not found','PRODUCT_NOT_FOUND');const variant=await ProductVariantModel.findOne({_id:variantId,productId,shopId,status:'active'}).session(session);if(!variant)throw new AppError(404,'Variant not found','VARIANT_NOT_FOUND');if(input.optionValues){validateOptions(product,input.optionValues);variant.optionValues=new Map(Object.entries(input.optionValues));variant.combinationKey=combination(input.optionValues);}if(input.sku&&input.sku.toUpperCase()!==variant.sku){await releaseSku(shopId,'variant',variantId,session);await claimSku(shopId,input.sku,'variant',variantId,session);}variant.set(input);await variant.save({session});await recordAuditEvent({...audit,actor,shopId,action:'variant.updated',targetType:'product_variant',targetId:variantId},session);result=variant;});return result;}finally{await session.endSession();}},
 async archiveVariant(shopId:string,productId:string,variantId:string,actor:AuthPrincipal,audit:AuditContext){const session=await mongoose.startSession();try{await session.withTransaction(async()=>{if(!await ProductModel.exists({_id:productId,shopId,status:{$ne:'archived'}}).session(session))throw new AppError(404,'Product not found','PRODUCT_NOT_FOUND');const v=await ProductVariantModel.findOneAndUpdate({_id:variantId,productId,shopId,status:'active'},{$set:{status:'disabled'}},{new:true,session});if(!v)throw new AppError(404,'Variant not found','VARIANT_NOT_FOUND');await releaseSku(shopId,'variant',variantId,session);await recordAuditEvent({...audit,actor,shopId,action:'variant.archived',targetType:'product_variant',targetId:variantId},session);});}finally{await session.endSession();}},
 async adjustStock(shopId:string,itemId:string,input:InventoryAdjustmentInput,actor:AuthPrincipal,audit:AuditContext){const session=await mongoose.startSession();try{let item!:InstanceType<typeof InventoryItemModel>;await session.withTransaction(async()=>{const updated=await InventoryItemModel.findOneAndUpdate({_id:itemId,shopId,$expr:{$gte:[{$add:['$stockOnHand',input.delta]},'$reservedStock']}},{$inc:{stockOnHand:input.delta}},{new:true,session});if(!updated)throw new AppError(409,'Adjustment would make available stock negative','INSUFFICIENT_AVAILABLE_STOCK');item=updated;await InventoryMovementModel.create([{shopId,inventoryItemId:item._id,productId:item.productId,variantId:item.variantId,delta:input.delta,reason:input.reason,note:input.note,actorId:actor.subject,balanceAfter:item.stockOnHand}],{session});await recordAuditEvent({...audit,actor,shopId,action:'inventory.adjusted',targetType:'inventory_item',targetId:item.id,metadata:{delta:input.delta,reason:input.reason}},session);});return{...item.toObject(),availableStock:item.stockOnHand-item.reservedStock};}finally{await session.endSession();}},
 async inventory(shopId:string,input:InventoryListInput){const filter:FilterQuery<import('../inventory/inventory.model.js').InventoryItem>={shopId,...(input.cursor?{_id:{$lt:new Types.ObjectId(input.cursor)}}:{})};if(input.search){const pattern=new RegExp(escapeRegex(input.search),'i');const[products,variants]=await Promise.all([ProductModel.find({shopId,$or:[{name:pattern},{slug:pattern},{sku:pattern}]}).select('_id').lean(),ProductVariantModel.find({shopId,sku:pattern}).select('_id productId').lean()]);const productIds=[...new Set([...products.map(x=>String(x._id)),...variants.map(x=>String(x.productId))])].map(x=>new Types.ObjectId(x));const variantIds=variants.map(x=>x._id);filter.$or=[{productId:{$in:productIds}},{variantId:{$in:variantIds}}];}if(input.stock==='out_of_stock')filter.$expr={$lte:[{$subtract:['$stockOnHand','$reservedStock']},0]};if(input.stock==='low_stock')filter.$expr={$and:[{$gt:[{$subtract:['$stockOnHand','$reservedStock']},0]},{$lte:[{$subtract:['$stockOnHand','$reservedStock']},'$lowStockThreshold']}]};if(input.stock==='in_stock')filter.$expr={$gt:[{$subtract:['$stockOnHand','$reservedStock']},'$lowStockThreshold']};const items=await InventoryItemModel.find(filter).sort({_id:-1}).limit(input.limit).lean();const productIds=[...new Set(items.map(x=>String(x.productId)))];const variantIds=items.flatMap(x=>x.variantId?[String(x.variantId)]:[]);const[products,variants]=await Promise.all([ProductModel.find({shopId,_id:{$in:productIds}}).select('name slug sku status productType').lean(),ProductVariantModel.find({shopId,_id:{$in:variantIds}}).select('sku optionValues status').lean()]);const byProduct=new Map(products.map(x=>[String(x._id),x]));const byVariant=new Map(variants.map(x=>[String(x._id),x]));return{items:items.map(item=>({...item,availableStock:item.stockOnHand-item.reservedStock,product:byProduct.get(String(item.productId))??null,variant:item.variantId?byVariant.get(String(item.variantId))??null:null})),nextCursor:items.length===input.limit?String(items.at(-1)!._id):null};},
 async list(shopId:string,q:ProductListInput,publicOnly=false){const filter:FilterQuery<Product>={shopId,...(publicOnly?{status:'published'}:q.status?{status:q.status}:{status:{$ne:'archived'}}),...(q.productType?{productType:q.productType}:{}),...(q.categoryId?{categoryIds:q.categoryId}:{}),...(q.minPrice!==undefined||q.maxPrice!==undefined?{basePricePaise:{...(q.minPrice!==undefined?{$gte:q.minPrice}:{}),...(q.maxPrice!==undefined?{$lte:q.maxPrice}:{})}}:{}),...(q.search?{$text:{$search:q.search}}:{}),...(q.cursor?{_id:{$lt:new Types.ObjectId(q.cursor)}}:{})};if(q.available!==undefined){const activeVariants=await ProductVariantModel.distinct('_id',{shopId,status:'active'});const availableIds=await InventoryItemModel.distinct('productId',{shopId,$and:[{$expr:{$gt:[{$subtract:['$stockOnHand','$reservedStock']},0]}},{$or:[{variantId:{$exists:false}},{variantId:{$in:activeVariants}}]}]});filter._id={...(filter._id as object??{}),...(q.available?{$in:availableIds}:{$nin:availableIds})};}const sort:Record<string,SortOrder>=q.sort==='price_asc'?{basePricePaise:1,_id:1}:q.sort==='price_desc'?{basePricePaise:-1,_id:-1}:q.sort==='name_asc'?{name:1,_id:1}:{_id:-1};const items=await ProductModel.find(filter).select(publicOnly?'name slug shortDescription categoryIds brand basePricePaise compareAtPricePaise tags publishedAt productType':'-__v').sort(sort).limit(q.limit).lean();const ids=items.map(item=>item._id);const [variants,inventory,media]=await Promise.all([ProductVariantModel.find({shopId,productId:{$in:ids},status:'active'}).select('productId sku pricePaise').lean(),InventoryItemModel.find({shopId,productId:{$in:ids}}).select('productId stockOnHand reservedStock lowStockThreshold').lean(),MediaAssetModel.find({shopId,resourceType:'product',resourceId:{$in:ids},status:'ready'}).select('resourceId deliveryUrl primary position').sort({primary:-1,position:1}).lean()]);const enriched=items.map(item=>{const productVariants=variants.filter(v=>String(v.productId)===String(item._id));const stock=inventory.filter(i=>String(i.productId)===String(item._id));const image=media.find(m=>String(m.resourceId)===String(item._id));return{...item,variantCount:productVariants.length,priceRangePaise:productVariants.length?{min:Math.min(...productVariants.map(v=>v.pricePaise)),max:Math.max(...productVariants.map(v=>v.pricePaise))}:null,inventory:{available:stock.reduce((n,i)=>n+i.stockOnHand-i.reservedStock,0),lowStock:stock.some(i=>i.stockOnHand-i.reservedStock>0&&i.stockOnHand-i.reservedStock<=i.lowStockThreshold)},thumbnailUrl:image?.deliveryUrl??null};});return{items:enriched,nextCursor:items.length===q.limit?String(items.at(-1)!._id):null};},
 async detail(shopId:string,id:string){const product=await ProductModel.findOne({_id:id,shopId}).select('-__v').lean();if(!product)throw new AppError(404,'Product not found','PRODUCT_NOT_FOUND');const [variants,inventory,media]=await Promise.all([ProductVariantModel.find({shopId,productId:id}).select('-__v').sort({createdAt:1}).lean(),InventoryItemModel.find({shopId,productId:id}).select('-__v').lean(),MediaAssetModel.find({shopId,resourceType:'product',resourceId:id,status:{$in:['pending','ready','cleanup_pending']}}).select('-uploadTokenHash -__v').sort({primary:-1,position:1}).lean()]);return{...product,variants,inventory:inventory.map(item=>({...item,availableStock:item.stockOnHand-item.reservedStock})),media};},
 async publicBySlug(shopId:string,slug:string){const product=await ProductModel.findOne({shopId,slug,status:'published'}).select('name slug description shortDescription categoryIds brand basePricePaise compareAtPricePaise tags publishedAt productType').lean();if(!product)throw new AppError(404,'Product not found','PRODUCT_NOT_FOUND');const[variants,inventory,media]=await Promise.all([product.productType==='variable'?ProductVariantModel.find({shopId,productId:product._id,status:'active'}).select('sku optionValues pricePaise mediaIds').lean():[],InventoryItemModel.find({shopId,productId:product._id}).select('variantId stockOnHand reservedStock lowStockThreshold').lean(),MediaAssetModel.find({shopId,resourceType:'product',resourceId:product._id,status:'ready'}).select('deliveryUrl primary position mimeType').sort({primary:-1,position:1}).lean()]);return{...product,variants:variants.map(variant=>{const stock=inventory.find(item=>String(item.variantId)===String(variant._id));return{...variant,availableStock:stock?stock.stockOnHand-stock.reservedStock:0};}),availableStock:inventory.reduce((sum,item)=>sum+item.stockOnHand-item.reservedStock,0),media};},
};


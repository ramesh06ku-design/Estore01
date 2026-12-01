import mongoose, { Schema, model, type InferSchemaType, type Model, type ClientSession } from 'mongoose';

const { models } = mongoose;
import { AppError } from '../../common/errors/app-error.js';
const schema = new Schema({ shopId:{type:Schema.Types.ObjectId,required:true}, sku:{type:String,required:true,uppercase:true,trim:true}, resourceType:{type:String,enum:['product','variant'],required:true}, resourceId:{type:Schema.Types.ObjectId,required:true} },{timestamps:true,strict:'throw'});
schema.index({shopId:1,sku:1},{unique:true,name:'unique_sku_per_shop'});schema.index({shopId:1,resourceType:1,resourceId:1},{unique:true,name:'sku_by_resource'});
export type SkuClaim=InferSchemaType<typeof schema>;export const SkuClaimModel=(models.SkuClaim as Model<SkuClaim>|undefined)??model<SkuClaim>('SkuClaim',schema);
export async function claimSku(shopId:string,sku:string,resourceType:'product'|'variant',resourceId:string,session:ClientSession){try{await SkuClaimModel.create([{shopId,sku:sku.toUpperCase(),resourceType,resourceId}],{session});}catch(e){if(typeof e==='object'&&e!==null&&'code'in e&&e.code===11000)throw new AppError(409,'SKU already exists in this shop','SKU_CONFLICT');throw e;}}
export async function releaseSku(shopId:string,resourceType:'product'|'variant',resourceId:string,session:ClientSession){await SkuClaimModel.deleteOne({shopId,resourceType,resourceId}).session(session);}

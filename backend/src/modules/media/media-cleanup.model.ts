import mongoose, { Schema,model,type InferSchemaType,type Model } from 'mongoose';

const { models } = mongoose;
const schema=new Schema({shopId:{type:Schema.Types.ObjectId,required:true},mediaId:{type:Schema.Types.ObjectId,required:true},providerPublicId:{type:String,required:true},status:{type:String,enum:['pending','processing','completed','failed'],default:'pending'},attempts:{type:Number,default:0},nextAttemptAt:{type:Date,default:Date.now},claimedUntil:{type:Date},lastError:{type:String,maxlength:500}},{timestamps:true,strict:'throw'});
schema.index({status:1,nextAttemptAt:1},{name:'cleanup_worker_queue'});schema.index({mediaId:1,status:1},{unique:true,partialFilterExpression:{status:{$in:['pending','processing','failed']}},name:'unique_active_media_cleanup'});
export type MediaCleanup=InferSchemaType<typeof schema>;export const MediaCleanupModel=(models.MediaCleanup as Model<MediaCleanup>|undefined)??model<MediaCleanup>('MediaCleanup',schema);
const quotaSchema=new Schema({shopId:{type:Schema.Types.ObjectId,required:true},resourceType:{type:String,required:true},resourceId:{type:Schema.Types.ObjectId,required:true},readyImages:{type:Number,default:0,min:0}},{timestamps:true,strict:'throw'});
quotaSchema.index({shopId:1,resourceType:1,resourceId:1},{unique:true,name:'unique_media_quota_counter'});
export type MediaQuota=InferSchemaType<typeof quotaSchema>;export const MediaQuotaModel=(models.MediaQuota as Model<MediaQuota>|undefined)??model<MediaQuota>('MediaQuota',quotaSchema);

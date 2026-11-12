import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { logger } from '../config/logger.js';
import { PlatformAdminModel } from '../modules/auth/platform-admin.model.js';
import { ShopMemberModel } from '../modules/auth/shop-member.model.js';
import { CustomerModel } from '../modules/customers/customer.model.js';
import { ShopModel } from '../modules/shops/shop.model.js';
import { AuthSessionModel } from '../modules/auth/auth-session.model.js';
import { AuthActionTokenModel } from '../modules/auth/auth-action-token.model.js';
import { AuditEventModel } from '../modules/audit/audit.model.js';
import { ShopInvitationModel } from '../modules/shop-members/shop-invitation.model.js';
import { PlanModel, ShopUsageModel } from '../modules/plans/plan.model.js';
import { CategoryModel } from '../modules/categories/category.model.js';
import { ProductModel, ProductVariantModel } from '../modules/products/product.model.js';
import { InventoryItemModel, InventoryMovementModel } from '../modules/inventory/inventory.model.js';
import { MediaAssetModel } from '../modules/media/media.model.js';
import { MediaCleanupModel, MediaQuotaModel } from '../modules/media/media-cleanup.model.js';
import { SkuClaimModel } from '../modules/products/sku-claim.model.js';

async function run(): Promise<void> {
  await connectDatabase();
  await Promise.all([
    PlatformAdminModel.createIndexes(),
    ShopMemberModel.createIndexes(),
    CustomerModel.createIndexes(),
    ShopModel.createIndexes(),
    AuthSessionModel.createIndexes(),
    AuthActionTokenModel.createIndexes(),
    AuditEventModel.createIndexes(),
    ShopInvitationModel.createIndexes(),
    PlanModel.createIndexes(), ShopUsageModel.createIndexes(), CategoryModel.createIndexes(), ProductModel.createIndexes(), ProductVariantModel.createIndexes(), InventoryItemModel.createIndexes(), InventoryMovementModel.createIndexes(), MediaAssetModel.createIndexes(),
    MediaCleanupModel.createIndexes(), MediaQuotaModel.createIndexes(), SkuClaimModel.createIndexes(),
  ]);
  logger.info('Database indexes created');
}

run()
  .catch((error: unknown) => {
    logger.error({ err: error }, 'Index creation failed');
    process.exitCode = 1;
  })
  .finally(async () => disconnectDatabase());

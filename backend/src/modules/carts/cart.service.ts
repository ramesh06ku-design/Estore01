
import { Types } from 'mongoose';
import { AppError } from '../../common/errors/app-error.js';
import { env } from '../../config/env.js';
import {
  ProductModel,
  ProductVariantModel,
} from '../products/product.model.js';
import { MediaAssetModel } from '../media/media.model.js';
import { CartModel } from './cart.model.js';
import type { AddCartLineInput } from './cart.validation.js';

const expiry = () =>
  new Date(Date.now() + env.CART_TTL_DAYS * 86_400_000);

/* ========================================
   Resolve current product and variant
======================================== */

async function resolveCatalogLine(
  shopId: string,
  productId: Types.ObjectId,
  variantId?: Types.ObjectId,
) {
  const product = await ProductModel.findOne({
    _id: productId,
    shopId,
    status: 'published',
  }).lean();

  if (!product) {
    throw new AppError(
      409,
      'Product is not available',
      'PRODUCT_NOT_AVAILABLE',
    );
  }

  if (product.productType === 'variable' && !variantId) {
    throw new AppError(
      400,
      'A variant is required for this product',
      'VARIANT_REQUIRED',
    );
  }

  if (product.productType === 'simple' && variantId) {
    throw new AppError(
      400,
      'This product does not accept a variant',
      'VARIANT_NOT_ALLOWED',
    );
  }

  const variant = variantId
    ? await ProductVariantModel.findOne({
        _id: variantId,
        productId: product._id,
        shopId,
        status: 'active',
      }).lean()
    : null;

  if (variantId && !variant) {
    throw new AppError(
      409,
      'Variant is not available',
      'VARIANT_NOT_AVAILABLE',
    );
  }

  return {
    product,
    variant,
    unitPricePaise:
      variant?.pricePaise ?? product.basePricePaise,
  };
}

/* ========================================
   Get cart with current product images
======================================== */

async function view(
  shopId: string,
  customerId: string,
) {
  const cart = await CartModel.findOne({
    shopId,
    customerId,
  }).lean();

  // Handle customers without an existing cart.
  if (!cart) {
    return {
      id: null,
      lines: [],
      subtotalPaise: 0,
      expiresAt: null,
    };
  }

  // Avoid unnecessary database queries for empty carts.
  if (cart.lines.length === 0) {
    return {
      id: String(cart._id),
      lines: [],
      subtotalPaise: 0,
      expiresAt: cart.expiresAt,
    };
  }

  // Collect unique product IDs.
  const productIds = [
    ...new Set(
      cart.lines.map((line) => String(line.productId)),
    ),
  ].map((id) => new Types.ObjectId(id));

  // Fetch product images using a single batch query.
  const media = await MediaAssetModel.find({
    shopId,
    resourceType: 'product',
    resourceId: { $in: productIds },
    status: 'ready',
    deliveryUrl: {
      $exists: true,
      $ne: '',
    },
  })
    .select('resourceId deliveryUrl')
    .sort({
      primary: -1,
      position: 1,
      _id: 1,
    })
    .lean();

  // Store the preferred image for each product.
  const thumbnailMap = new Map<string, string>();

  for (const asset of media) {
    const productId = String(asset.resourceId);

    if (
      asset.deliveryUrl &&
      !thumbnailMap.has(productId)
    ) {
      thumbnailMap.set(
        productId,
        asset.deliveryUrl,
      );
    }
  }

  // Resolve current product details and pricing.
  const lines = await Promise.all(
    cart.lines.map(async (line) => {
      const current = await resolveCatalogLine(
        shopId,
        line.productId,
        line.variantId ?? undefined,
      );

      return {
        id: String(line._id),

        productId: String(line.productId),

        variantId: line.variantId
          ? String(line.variantId)
          : undefined,

        quantity: line.quantity,

        name: current.product.name,

        sku:
          current.variant?.sku ??
          current.product.sku,

        optionValues:
          current.variant?.optionValues ?? {},

        thumbnailUrl:
          thumbnailMap.get(
            String(line.productId),
          ) ?? null,

        unitPricePaise:
          current.unitPricePaise,

        lineTotalPaise:
          current.unitPricePaise * line.quantity,
      };
    }),
  );

  return {
    id: String(cart._id),

    lines,

    subtotalPaise: lines.reduce(
      (sum, line) => sum + line.lineTotalPaise,
      0,
    ),

    expiresAt: cart.expiresAt,
  };
}

/* ========================================
   Cart operations
======================================== */

export const cartService = {
  get: view,

  /* Add product to cart */

  async add(
    shopId: string,
    customerId: string,
    input: AddCartLineInput,
  ) {
    await resolveCatalogLine(
      shopId,
      new Types.ObjectId(input.productId),
      input.variantId
        ? new Types.ObjectId(input.variantId)
        : undefined,
    );

    let cart = await CartModel.findOne({
      shopId,
      customerId,
    });

    if (!cart) {
      cart = await CartModel.create({
        shopId,
        customerId,
        lines: [],
        expiresAt: expiry(),
      });
    }

    const duplicate = cart.lines.find(
      (line) =>
        String(line.productId) === input.productId &&
        String(line.variantId ?? '') ===
          (input.variantId ?? ''),
    );

    if (duplicate) {
      if (
        duplicate.quantity + input.quantity >
        env.MAX_CART_QUANTITY
      ) {
        throw new AppError(
          400,
          'Maximum quantity exceeded',
          'CART_QUANTITY_LIMIT',
        );
      }

      duplicate.quantity += input.quantity;
    } else {
      if (cart.lines.length >= env.MAX_CART_LINES) {
        throw new AppError(
          409,
          'Cart line limit reached',
          'CART_LINE_LIMIT',
        );
      }

      cart.lines.push({
        productId: new Types.ObjectId(
          input.productId,
        ),

        variantId: input.variantId
          ? new Types.ObjectId(input.variantId)
          : undefined,

        quantity: input.quantity,
      });
    }

    cart.expiresAt = expiry();

    await cart.save();

    return view(shopId, customerId);
  },

  /* Update product quantity */

  async update(
    shopId: string,
    customerId: string,
    lineId: string,
    quantity: number,
  ) {
    const cart = await CartModel.findOne({
      shopId,
      customerId,
    });

    const line = cart?.lines.id(lineId);

    if (!cart || !line) {
      throw new AppError(
        404,
        'Cart line not found',
        'CART_LINE_NOT_FOUND',
      );
    }

    line.quantity = quantity;

    cart.expiresAt = expiry();

    await cart.save();

    return view(shopId, customerId);
  },

  /* Remove product from cart */

  async remove(
    shopId: string,
    customerId: string,
    lineId: string,
  ) {
    const result = await CartModel.updateOne(
      {
        shopId,
        customerId,
        'lines._id': lineId,
      },
      {
        $pull: {
          lines: {
            _id: lineId,
          },
        },

        $set: {
          expiresAt: expiry(),
        },
      },
    );

    if (!result.modifiedCount) {
      throw new AppError(
        404,
        'Cart line not found',
        'CART_LINE_NOT_FOUND',
      );
    }

    return view(shopId, customerId);
  },

  /* Clear complete cart */

  async clear(
    shopId: string,
    customerId: string,
  ) {
    await CartModel.updateOne(
      {
        shopId,
        customerId,
      },
      {
        $set: {
          lines: [],
          expiresAt: expiry(),
        },
      },
    );
  },
};

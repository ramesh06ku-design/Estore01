import mongoose, { type ClientSession } from 'mongoose';
import { AppError } from '../../common/errors/app-error.js';
import { env } from '../../config/env.js';
import { recordAuditEvent, type AuditContext } from '../audit/audit.service.js';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { cartService } from '../carts/cart.service.js';
import { ShippingZoneModel, ShopShippingSettingsModel } from './shipping.model.js';
import type {
  ShippingQuoteInput,
  ShippingSettingsInput,
  ShippingZoneCreateInput,
  ShippingZoneUpdateInput,
} from './shipping.validation.js';

type ShippingMethodQuote = {
  method: 'delivery' | 'store_pickup';
  chargePaise: number;
  freeShippingApplied: boolean;
  zoneId?: string;
  zoneName?: string;
  estimatedDeliveryDays?: { min: number; max: number };
  estimatedReadyDays?: number;
};

export type ShippingQuote = {
  serviceable: boolean;
  pincode: string;
  subtotalPaise: number;
  methods: ShippingMethodQuote[];
  unserviceableReason?: {
    code: 'MINIMUM_ORDER_NOT_MET' | 'SHIPPING_DISABLED' | 'PINCODE_EXCLUDED' | 'PINCODE_NOT_SUPPORTED';
    message: string;
    minimumOrderValuePaise?: number;
  };
  configuration: { settingsId: string | null; revision: number; updatedAt: Date | null };
};

const legacyDefaults = (): ShippingSettingsInput => ({
  shippingEnabled: true,
  defaultShippingChargePaise: env.CHECKOUT_SHIPPING_PAISE,
  supportedPincodes: [],
  excludedPincodes: [],
  storePickup: { enabled: false, chargePaise: 0 },
});

function duplicateKey(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 11000;
}

function assertZoneAllowedBySettings(pincodes: readonly string[], settings: ShippingSettingsInput): void {
  const excluded = new Set(settings.excludedPincodes);
  const supported = new Set(settings.supportedPincodes);
  for (const pincode of pincodes) {
    if (excluded.has(pincode)) throw new AppError(409, `Pincode ${pincode} is excluded by shop settings`, 'SHIPPING_ZONE_PINCODE_EXCLUDED');
    if (supported.size > 0 && !supported.has(pincode)) {
      throw new AppError(409, `Pincode ${pincode} is outside the supported-pincode allowlist`, 'SHIPPING_ZONE_PINCODE_NOT_ALLOWED');
    }
  }
}

async function effectiveSettings(shopId: string, session?: ClientSession): Promise<{
  value: ShippingSettingsInput;
  id: string | null;
  revision: number;
  updatedAt: Date | null;
}> {
  const query = ShopShippingSettingsModel.findOne({ shopId }).lean();
  if (session) query.session(session);
  const document = await query;
  if (!document) return { value: legacyDefaults(), id: null, revision: 0, updatedAt: null };
  return {
    value: {
      shippingEnabled: document.shippingEnabled,
      defaultShippingChargePaise: document.defaultShippingChargePaise,
      ...(document.freeShippingThresholdPaise == null ? {} : { freeShippingThresholdPaise: document.freeShippingThresholdPaise }),
      ...(document.minimumOrderValuePaise == null ? {} : { minimumOrderValuePaise: document.minimumOrderValuePaise }),
      supportedPincodes: [...document.supportedPincodes],
      excludedPincodes: [...document.excludedPincodes],
      ...(document.defaultDeliveryEstimate ? {
        defaultDeliveryEstimate: {
          minDays: document.defaultDeliveryEstimate.minDays,
          maxDays: document.defaultDeliveryEstimate.maxDays,
        },
      } : {}),
      storePickup: {
        enabled: document.storePickup.enabled,
        chargePaise: document.storePickup.chargePaise,
        ...(document.storePickup.estimatedReadyDays == null ? {} : { estimatedReadyDays: document.storePickup.estimatedReadyDays }),
      },
    },
    id: String(document._id),
    revision: document.configurationRevision,
    updatedAt: document.updatedAt,
  };
}

async function lockSettings(shopId: string, session: ClientSession) {
  const defaults = legacyDefaults();
  return ShopShippingSettingsModel.findOneAndUpdate(
    { shopId },
    {
      $setOnInsert: { shopId, ...defaults },
      $inc: { configurationRevision: 1 },
    },
    { upsert: true, new: true, session, setDefaultsOnInsert: false },
  );
}

export async function calculateShippingQuote(
  shopId: string,
  subtotalPaise: number,
  pincode: string,
  session?: ClientSession,
): Promise<ShippingQuote> {
  if (!Number.isSafeInteger(subtotalPaise) || subtotalPaise < 0) {
    throw new AppError(409, 'Cart subtotal is outside the supported range', 'INVALID_ORDER_TOTAL');
  }
  const settings = await effectiveSettings(shopId, session);
  const base = {
    pincode,
    subtotalPaise,
    configuration: { settingsId: settings.id, revision: settings.revision, updatedAt: settings.updatedAt },
  };
  if (settings.value.minimumOrderValuePaise !== undefined && subtotalPaise < settings.value.minimumOrderValuePaise) {
    return {
      ...base, serviceable: false, methods: [],
      unserviceableReason: {
        code: 'MINIMUM_ORDER_NOT_MET',
        message: 'Cart subtotal does not meet the shop minimum order value',
        minimumOrderValuePaise: settings.value.minimumOrderValuePaise,
      },
    };
  }

  const methods: ShippingMethodQuote[] = [];
  let deliveryReason: ShippingQuote['unserviceableReason'];
  if (!settings.value.shippingEnabled) {
    deliveryReason = { code: 'SHIPPING_DISABLED', message: 'Delivery is disabled for this shop' };
  } else if (settings.value.excludedPincodes.includes(pincode)) {
    deliveryReason = { code: 'PINCODE_EXCLUDED', message: 'Delivery is not available to this pincode' };
  } else if (settings.value.supportedPincodes.length > 0 && !settings.value.supportedPincodes.includes(pincode)) {
    deliveryReason = { code: 'PINCODE_NOT_SUPPORTED', message: 'This pincode is outside the shop service area' };
  } else {
    const zoneQuery = ShippingZoneModel.findOne({ shopId, status: 'active', pincodes: pincode }).lean();
    if (session) zoneQuery.session(session);
    const zone = await zoneQuery;
    const freeShippingApplied = settings.value.freeShippingThresholdPaise !== undefined
      && subtotalPaise >= settings.value.freeShippingThresholdPaise;
    methods.push({
      method: 'delivery',
      chargePaise: freeShippingApplied ? 0 : (zone?.shippingChargePaise ?? settings.value.defaultShippingChargePaise),
      freeShippingApplied,
      ...(zone ? { zoneId: String(zone._id), zoneName: zone.name } : {}),
      ...((zone?.deliveryEstimate ?? settings.value.defaultDeliveryEstimate) ? {
        estimatedDeliveryDays: {
          min: (zone?.deliveryEstimate ?? settings.value.defaultDeliveryEstimate)!.minDays,
          max: (zone?.deliveryEstimate ?? settings.value.defaultDeliveryEstimate)!.maxDays,
        },
      } : {}),
    });
  }

  if (settings.value.storePickup.enabled) {
    methods.push({
      method: 'store_pickup',
      chargePaise: settings.value.storePickup.chargePaise,
      freeShippingApplied: false,
      ...(settings.value.storePickup.estimatedReadyDays === undefined
        ? {}
        : { estimatedReadyDays: settings.value.storePickup.estimatedReadyDays }),
    });
  }
  return {
    ...base,
    serviceable: methods.length > 0,
    methods,
    ...(methods.length === 0 && deliveryReason ? { unserviceableReason: deliveryReason } : {}),
  };
}

export const shippingService = {
  async getSettings(shopId: string) {
    const settings = await effectiveSettings(shopId);
    return { id: settings.id, ...settings.value, configurationRevision: settings.revision, updatedAt: settings.updatedAt };
  },

  async updateSettings(shopId: string, input: ShippingSettingsInput, actor: AuthPrincipal, audit: AuditContext) {
    const session = await mongoose.startSession();
    try {
      let result: InstanceType<typeof ShopShippingSettingsModel> | undefined;
      await session.withTransaction(async () => {
        const activeZones = await ShippingZoneModel.find({ shopId, status: 'active' }).session(session).lean();
        for (const zone of activeZones) assertZoneAllowedBySettings(zone.pincodes, input);
        const document = await ShopShippingSettingsModel.findOne({ shopId }).session(session)
          ?? new ShopShippingSettingsModel({ shopId });
        document.set(input);
        document.set('freeShippingThresholdPaise', input.freeShippingThresholdPaise);
        document.set('minimumOrderValuePaise', input.minimumOrderValuePaise);
        document.configurationRevision += 1;
        result = await document.save({ session });
        await recordAuditEvent({ ...audit, actor, shopId, action: 'shipping.settings_updated', targetType: 'shipping_settings', targetId: result.id }, session);
      });
      return result!;
    } finally { await session.endSession(); }
  },

  async listZones(shopId: string) {
    return ShippingZoneModel.find({ shopId, status: 'active' }).sort({ createdAt: 1, _id: 1 }).lean();
  },

  async createZone(shopId: string, input: ShippingZoneCreateInput, actor: AuthPrincipal, audit: AuditContext) {
    const session = await mongoose.startSession();
    try {
      let result: InstanceType<typeof ShippingZoneModel> | undefined;
      await session.withTransaction(async () => {
        await lockSettings(shopId, session);
        const settings = (await effectiveSettings(shopId, session)).value;
        assertZoneAllowedBySettings(input.pincodes, settings);
        const created = await ShippingZoneModel.create([{
          ...input, shopId, nameNormalized: input.name.toLowerCase(), status: 'active',
        }], { session });
        result = created[0]!;
        await recordAuditEvent({ ...audit, actor, shopId, action: 'shipping.zone_created', targetType: 'shipping_zone', targetId: result.id }, session);
      });
      return result!;
    } catch (error) {
      if (duplicateKey(error)) throw new AppError(409, 'An active zone already uses this name or pincode', 'SHIPPING_ZONE_CONFLICT');
      throw error;
    } finally { await session.endSession(); }
  },

  async updateZone(shopId: string, zoneId: string, input: ShippingZoneUpdateInput, actor: AuthPrincipal, audit: AuditContext) {
    const session = await mongoose.startSession();
    try {
      let result: InstanceType<typeof ShippingZoneModel> | undefined;
      await session.withTransaction(async () => {
        await lockSettings(shopId, session);
        const zone = await ShippingZoneModel.findOne({ _id: zoneId, shopId, status: 'active' }).session(session);
        if (!zone) throw new AppError(404, 'Shipping zone not found', 'SHIPPING_ZONE_NOT_FOUND');
        const pincodes = input.pincodes ?? zone.pincodes;
        assertZoneAllowedBySettings(pincodes, (await effectiveSettings(shopId, session)).value);
        zone.set(input);
        if (input.name) zone.nameNormalized = input.name.toLowerCase();
        result = await zone.save({ session });
        await recordAuditEvent({ ...audit, actor, shopId, action: 'shipping.zone_updated', targetType: 'shipping_zone', targetId: zoneId }, session);
      });
      return result!;
    } catch (error) {
      if (duplicateKey(error)) throw new AppError(409, 'An active zone already uses this name or pincode', 'SHIPPING_ZONE_CONFLICT');
      throw error;
    } finally { await session.endSession(); }
  },

  async archiveZone(shopId: string, zoneId: string, actor: AuthPrincipal, audit: AuditContext) {
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        await lockSettings(shopId, session);
        const zone = await ShippingZoneModel.findOneAndUpdate(
          { _id: zoneId, shopId, status: 'active' },
          { $set: { status: 'archived', archivedAt: new Date() } },
          { new: true, session },
        );
        if (!zone) throw new AppError(404, 'Shipping zone not found', 'SHIPPING_ZONE_NOT_FOUND');
        await recordAuditEvent({ ...audit, actor, shopId, action: 'shipping.zone_archived', targetType: 'shipping_zone', targetId: zoneId }, session);
      });
    } finally { await session.endSession(); }
  },

  async quoteCart(shopId: string, customerId: string, input: ShippingQuoteInput) {
    const cart = await cartService.get(shopId, customerId);
    if (!cart.lines.length) throw new AppError(409, 'Cart is empty', 'CART_EMPTY');
    const quote = await calculateShippingQuote(shopId, cart.subtotalPaise, input.deliveryAddress.postalCode);
    return {
      serviceable: quote.serviceable,
      pincode: quote.pincode,
      subtotalPaise: quote.subtotalPaise,
      methods: quote.methods,
      ...(quote.unserviceableReason ? { unserviceableReason: quote.unserviceableReason } : {}),
    };
  },
};

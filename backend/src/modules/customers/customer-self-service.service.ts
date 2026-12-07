import { Types } from 'mongoose';
import { AppError } from '../../common/errors/app-error.js';
import { CustomerModel } from './customer.model.js';
import type { CustomerProfileInput, SavedAddressInput } from './customer-self-service.validation.js';

const view = (customer: InstanceType<typeof CustomerModel>) => ({
  id: customer.id, email: customer.emailNormalized, displayName: customer.displayName,
  phone: customer.phone ?? '', savedAddresses: customer.savedAddresses,
});
async function owned(shopId: string, customerId: string) {
  const customer = await CustomerModel.findOne({ _id: customerId, shopId, status: 'active' });
  if (!customer) throw new AppError(404, 'Customer not found', 'CUSTOMER_NOT_FOUND');
  return customer;
}
export const customerSelfService = {
  async profile(shopId: string, customerId: string) { return view(await owned(shopId, customerId)); },
  async updateProfile(shopId: string, customerId: string, input: CustomerProfileInput) {
    const customer = await owned(shopId, customerId); customer.displayName = input.displayName;
    customer.phone = input.phone || null; await customer.save(); return view(customer);
  },
  async addAddress(shopId: string, customerId: string, input: SavedAddressInput) {
    const customer = await owned(shopId, customerId);
    if (customer.savedAddresses.length >= 10) throw new AppError(409, 'Saved address limit reached', 'ADDRESS_LIMIT_REACHED');
    if (input.isDefault || customer.savedAddresses.length === 0) customer.savedAddresses.forEach((address) => { address.isDefault = false; });
    customer.savedAddresses.push({ ...input, _id: new Types.ObjectId(), isDefault: input.isDefault || customer.savedAddresses.length === 0 } as never);
    await customer.save(); return view(customer);
  },
  async updateAddress(shopId: string, customerId: string, addressId: string, input: SavedAddressInput) {
    const customer = await owned(shopId, customerId); const address = customer.savedAddresses.id(addressId);
    if (!address) throw new AppError(404, 'Saved address not found', 'ADDRESS_NOT_FOUND');
    if (input.isDefault) customer.savedAddresses.forEach((item) => { item.isDefault = false; });
    Object.assign(address, input); await customer.save(); return view(customer);
  },
  async removeAddress(shopId: string, customerId: string, addressId: string) {
    const customer = await owned(shopId, customerId); const address = customer.savedAddresses.id(addressId);
    if (!address) throw new AppError(404, 'Saved address not found', 'ADDRESS_NOT_FOUND');
    const wasDefault = address.isDefault; address.deleteOne();
    if (wasDefault && customer.savedAddresses[0]) customer.savedAddresses[0].isDefault = true;
    await customer.save(); return view(customer);
  },
};

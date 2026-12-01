export interface TenantContext {
  shopId: string;
  slug: string;
  name: string;
  status: 'active' | 'suspended';
}

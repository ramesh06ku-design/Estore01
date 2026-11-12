export type TenantRole = 'shop_owner' | 'shop_admin' | 'customer';
export type Role = 'super_admin' | TenantRole;
export type AuthDomain = 'platform' | 'shop_member' | 'customer';

export type AuthPrincipal =
  | { subject: string; role: 'super_admin'; sessionId: string }
  | { subject: string; role: TenantRole; shopId: string; sessionId: string };

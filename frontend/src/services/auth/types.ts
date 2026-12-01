export type AuthDomain = 'platform' | 'shop_member' | 'customer';
export type AuthRole = 'super_admin' | 'shop_owner' | 'shop_admin' | 'customer';

export interface AuthPrincipal {
  id: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  role: AuthRole;
}

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  principal: AuthPrincipal;
}

export interface PersistedSession {
  refreshToken: string;
  principal: AuthPrincipal;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface CustomerRegistrationInput extends LoginInput {
  displayName: string;
}

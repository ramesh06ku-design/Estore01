import bcrypt from 'bcryptjs';
import { env } from '../../config/env.js';

const dummyHash = '$2a$12$C6UzMDM.H6dfI/f/IKcEe.5KqVFBWnI3pG.X1gZgYs5m1Z/YD4B9K';

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, env.BCRYPT_ROUNDS);
}

export function verifyPassword(password: string, passwordHash?: string): Promise<boolean> {
  return bcrypt.compare(password, passwordHash ?? dummyHash);
}

import { Router } from 'express';
import { asyncHandler } from '../../common/utils/async-handler.js';
import { authenticate, requireTenantRole } from '../auth/auth.middleware.js';
import { acceptInvitation, changeMemberRole, deactivateMember, inviteMember, listMembers } from './shop-member.controller.js';

export const shopMemberRouter = Router();
shopMemberRouter.post('/invitations/accept', asyncHandler(acceptInvitation));
shopMemberRouter.use(authenticate, requireTenantRole('shop_owner', 'shop_admin'));
shopMemberRouter.post('/invitations', asyncHandler(inviteMember));
shopMemberRouter.get('/', asyncHandler(listMembers));
shopMemberRouter.patch('/:memberId/role', asyncHandler(changeMemberRole));
shopMemberRouter.delete('/:memberId', asyncHandler(deactivateMember));

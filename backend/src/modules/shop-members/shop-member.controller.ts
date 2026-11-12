import type { Request, Response } from 'express';
import { acceptInvitationSchema, changeMemberRoleSchema, inviteMemberSchema, listMembersQuerySchema } from './shop-member.validation.js';
import { shopMemberService } from './shop-member.service.js';

function auditContext(req: Request) {
  return { requestId: req.requestId, ...(req.auth ? { actor: req.auth } : {}), shopId: req.tenant!.shopId };
}

export async function inviteMember(req: Request, res: Response): Promise<void> {
  const result = await shopMemberService.invite(
    req.tenant!.shopId, req.auth!, inviteMemberSchema.parse(req.body), auditContext(req),
  );
  res.status(201).json({ success: true, data: result });
}

export async function acceptInvitation(req: Request, res: Response): Promise<void> {
  const result = await shopMemberService.accept(req.tenant!.shopId, acceptInvitationSchema.parse(req.body), auditContext(req));
  res.status(201).json({ success: true, data: result });
}

export async function listMembers(req: Request, res: Response): Promise<void> {
  const result = await shopMemberService.list(req.tenant!.shopId, listMembersQuerySchema.parse(req.query));
  res.json({ success: true, data: result });
}

export async function changeMemberRole(req: Request, res: Response): Promise<void> {
  const { role } = changeMemberRoleSchema.parse(req.body);
  await shopMemberService.changeRole(req.tenant!.shopId, req.auth!, req.params.memberId ?? '', role, auditContext(req));
  res.status(204).send();
}

export async function deactivateMember(req: Request, res: Response): Promise<void> {
  await shopMemberService.deactivate(req.tenant!.shopId, req.auth!, req.params.memberId ?? '', auditContext(req));
  res.status(204).send();
}

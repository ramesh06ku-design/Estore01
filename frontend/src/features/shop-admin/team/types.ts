export type MemberRole = "shop_owner" | "shop_admin";
export interface TeamMember {
  _id: string;
  emailNormalized: string;
  displayName: string;
  role: MemberRole;
  status: "active" | "disabled";
  emailVerifiedAt?: string;
  createdAt: string;
}
export interface TeamPage {
  items: TeamMember[];
  nextCursor: string | null;
}

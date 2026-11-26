export const ROLES = ["owner", "advisor", "mechanic"] as const;
export type Role = (typeof ROLES)[number];

/** The signed-in staff member. Every store call that touches business data takes one. */
export interface StaffCtx {
  orgId: string;
  staffId: string;
  role: Role;
}

export const ALL_STAFF: Role[] = ["owner", "advisor", "mechanic"];
export const DESK: Role[] = ["owner", "advisor"];
export const OWNER: Role[] = ["owner"];

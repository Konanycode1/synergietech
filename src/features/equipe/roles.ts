import type { EquipeRole } from "@/features/equipe/api/use-equipe";
import { RoleSTS } from "@/features/interface/enum";
import type { User } from "@/features/interface/user.type";

export type Editing = { mode: "create"; role: EquipeRole } | { mode: "edit"; membre: User } | null;

export const EQUIPE_ROLES: EquipeRole[] = [
  RoleSTS.COMMERCIAL,
  RoleSTS.TECHNICIEN,
  RoleSTS.SECRETAIRE,
  RoleSTS.ADMIN,
];

export const ROLE_LABEL: Record<EquipeRole, string> = {
  [RoleSTS.COMMERCIAL]: "Commercial",
  [RoleSTS.TECHNICIEN]: "Technicien",
  [RoleSTS.SECRETAIRE]: "Secrétaire",
  [RoleSTS.ADMIN]: "Administrateur",
};

export const ROLE_STYLE: Record<EquipeRole, string> = {
  [RoleSTS.COMMERCIAL]: "bg-chart-1/15 text-chart-1 border-chart-1/30",
  [RoleSTS.TECHNICIEN]: "bg-warning/15 text-warning border-warning/30",
  [RoleSTS.SECRETAIRE]: "bg-chart-2/15 text-chart-2 border-chart-2/30",
  [RoleSTS.ADMIN]: "bg-primary/10 text-primary border-primary/20",
};

export function isEquipeRole(role: RoleSTS): role is EquipeRole {
  return EQUIPE_ROLES.includes(role as EquipeRole);
}

export function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

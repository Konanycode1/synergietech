import { RoleSTS } from "./enum";

export interface User {
  id: string;
  email: string;
  password: string;
  role: RoleSTS;
  name: string | null;
  phone: string | null;
  isActive: boolean;
  /** Renseigné par l'API après sa mise à jour ; absent tant qu'elle ne le renvoie pas. */
  lastLoginAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateUserDto {
  email: string;
  password: string;
  role: RoleSTS;
  name?: string;
  phone?: string;
}

export interface UpdateUserDto {
  email?: string;
  password?: string;
  role?: RoleSTS;
  name?: string;
  phone?: string;
  isActive?: boolean;
}

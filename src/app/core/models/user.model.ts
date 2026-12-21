export type UserRole = 'ADMIN' | 'MERCHANDISER' | 'RESPONSABLE_MERCH' | 'BE' | 'CLIENT';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  clientScope: string;
  avatarUrl: string;
  active: boolean;
  permissions: string[];
  password?: string;
}

export interface LoginResponse {
  token: string;
  user: UserProfile;
  permissions: string[];
}

export type RbacMatrix = Record<UserRole, string[]>;
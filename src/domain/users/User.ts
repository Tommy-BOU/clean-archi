export type UserProfile = 'student' | 'teacher';
export type AccountRole = 'member' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  profile: UserProfile;
  role: AccountRole;
  createdAt: string;
}

export interface StoredUser extends User {
  passwordSalt: string;
  passwordHash: string;
}

export function publicUser(user: User): User {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    profile: user.profile,
    role: user.role,
    createdAt: user.createdAt,
  };
}

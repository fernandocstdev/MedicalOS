import { SetMetadata } from '@nestjs/common';
import type { UserRole } from '@medicalos/db';

export const ROLES_KEY = 'auth:roles';

/** Restringe un endpoint a los roles indicados (rol definido en `users.role` del tenant). */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

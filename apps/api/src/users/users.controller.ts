import { Controller, Get } from '@nestjs/common';
import { PROVIDER_ADMIN_ROLES } from '@medicalos/types';
import { CurrentContext, type RequestContext } from '../auth/request-context';
import { Roles } from '../auth/roles.decorator';

/**
 * Personal de la clínica. Por ahora solo lectura, para elegir a quién darle perfil de médico;
 * el alta de usuarios llega con el módulo de Usuarios y permisos.
 */
@Controller('users')
@Roles(...PROVIDER_ADMIN_ROLES)
export class UsersController {
  @Get()
  async list(@CurrentContext() { db }: RequestContext) {
    const users = await db.user.findMany({
      where:   { isActive: true },
      orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
      select:  { id: true, firstName: true, lastName: true, email: true, role: true, provider: { select: { id: true } } },
    });
    return users.map(({ provider, ...user }) => ({ ...user, providerId: provider?.id ?? null }));
  }
}

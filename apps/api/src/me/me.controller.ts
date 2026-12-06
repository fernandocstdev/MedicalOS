import { Controller, Get } from '@nestjs/common';
import { CurrentContext, type RequestContext } from '../auth/request-context';

/** Endpoint mínimo para que el web compruebe sesión, tenant y rol del usuario. */
@Controller('me')
export class MeController {
  @Get()
  me(@CurrentContext() { tenant, user }: RequestContext) {
    return {
      user:   { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, role: user.role },
      tenant: { slug: tenant.slug, name: tenant.name, status: tenant.status, plan: tenant.plan, timezone: tenant.timezone },
    };
  }
}

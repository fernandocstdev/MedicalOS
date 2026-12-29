import { Controller, Get } from '@nestjs/common';
import { isDentalSpecialty, isReadOnly, paidPeriodOf, trialOf } from '@medicalos/types';
import { CurrentContext, type RequestContext } from '../auth/request-context';

/** Endpoint mínimo para que el web compruebe sesión, tenant y rol del usuario. */
@Controller('me')
export class MeController {
  @Get()
  async me(@CurrentContext() { db, tenant, user }: RequestContext) {
    const provider = await db.provider.findUnique({ where: { userId: user.id }, select: { id: true, specialty: true } });
    return {
      user:   {
        id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName, role: user.role,
        providerId: provider?.id ?? null, isDentist: provider !== null && isDentalSpecialty(provider.specialty),
      },
      tenant: {
        slug: tenant.slug, name: tenant.name, status: tenant.status, plan: tenant.plan, timezone: tenant.timezone,
        trial: trialOf(tenant), paidPeriod: paidPeriodOf(tenant), readOnly: isReadOnly(tenant),
      },
    };
  }
}

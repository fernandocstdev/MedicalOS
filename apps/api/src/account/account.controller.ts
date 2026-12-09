import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { signupClinicSchema, signupSlugSchema, type SignupClinicInput } from '@medicalos/validations';
import { SessionOnly } from '../auth/public.decorator';
import { CurrentSession, type AccountSession } from '../auth/request-context';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { AccountService } from './account.service';

/**
 * La cuenta fuera de cualquier clínica, desde el portal raíz: registrar una clínica y elegir a cuál
 * entrar. Exige sesión de Clerk, no clínica (`@SessionOnly()`).
 */
@Controller('account')
@SessionOnly()
export class AccountController {
  constructor(private readonly account: AccountService) {}

  @Get('signup-config')
  signupConfig() {
    return this.account.signupConfig();
  }

  @Get('slug-availability')
  slugAvailability(@Query('slug', new ZodValidationPipe(signupSlugSchema)) slug: string) {
    return this.account.slugAvailability(slug);
  }

  @Get('clinics')
  clinics(@CurrentSession() { clerkUserId }: AccountSession) {
    return this.account.clinics(clerkUserId);
  }

  @Post('clinics')
  createClinic(
    @CurrentSession() { clerkUserId }: AccountSession,
    @Body(new ZodValidationPipe(signupClinicSchema)) input: SignupClinicInput,
  ) {
    return this.account.createClinic(clerkUserId, input);
  }
}

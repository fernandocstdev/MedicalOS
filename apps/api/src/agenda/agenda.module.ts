import { Module } from '@nestjs/common';
import { ProvidersController } from './providers.controller';
import { SpecialtiesController } from './specialties';
import { ProvidersService } from './providers.service';

@Module({ controllers: [ProvidersController, SpecialtiesController], providers: [ProvidersService] })
export class AgendaModule {}

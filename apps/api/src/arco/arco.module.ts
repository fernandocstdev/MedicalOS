import { Module } from '@nestjs/common';
import { ArcoController } from './arco.controller';
import { ArcoService } from './arco.service';

@Module({ controllers: [ArcoController], providers: [ArcoService] })
export class ArcoModule {}

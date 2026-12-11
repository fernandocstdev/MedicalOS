import { Module } from '@nestjs/common';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { EncountersController } from './encounters.controller';
import { EncountersService } from './encounters.service';

@Module({ controllers: [EncountersController, DocumentsController], providers: [EncountersService, DocumentsService] })
export class EncountersModule {}

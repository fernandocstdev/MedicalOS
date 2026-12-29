import { Module } from '@nestjs/common';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { EncountersController } from './encounters.controller';
import { EncountersService } from './encounters.service';
import { FormsController } from './forms.controller';
import { FormsService } from './forms.service';

@Module({
  controllers: [EncountersController, DocumentsController, FormsController],
  providers:   [EncountersService, DocumentsService, FormsService],
})
export class EncountersModule {}

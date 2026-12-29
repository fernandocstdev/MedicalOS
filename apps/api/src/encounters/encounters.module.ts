import { Module } from '@nestjs/common';
import { ConsentTemplatesController } from './consent-templates.controller';
import { ConsentTemplatesService } from './consent-templates';
import { DentalChartController } from './dental-chart.controller';
import { DentalChartService } from './dental-chart.service';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { StudyOrdersController } from './study-orders.controller';
import { StudyOrdersService } from './study-orders.service';
import { EncountersController } from './encounters.controller';
import { EncountersService } from './encounters.service';
import { EvolutionController } from './evolution.controller';
import { EvolutionService } from './evolution.service';
import { FormsController } from './forms.controller';
import { FormsService } from './forms.service';
import { NoteTemplatesController } from './note-templates.controller';
import { NoteTemplatesService } from './note-templates.service';

@Module({
  controllers: [EncountersController, DentalChartController, DocumentsController, StudyOrdersController, EvolutionController, FormsController, NoteTemplatesController, ConsentTemplatesController],
  providers:   [EncountersService, DentalChartService, DocumentsService, StudyOrdersService, EvolutionService, FormsService, NoteTemplatesService, ConsentTemplatesService],
})
export class EncountersModule {}

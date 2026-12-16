import { Module } from '@nestjs/common';
import { MedicalRecordController } from './medical-record.controller';
import { MedicalRecordService } from './medical-record';
import { PatientChangesController } from './patient-changes.controller';
import { PatientChangesService } from './patient-changes';
import { PatientFileLinksController, PatientFilesController } from './patient-files.controller';
import { PatientFilesService } from './patient-files';
import { PatientTagsController } from './patient-tags.controller';
import { PatientTagsService } from './patient-tags';
import { PatientsController } from './patients.controller';
import { PatientsService } from './patients.service';

@Module({
  controllers: [PatientsController, MedicalRecordController, PatientChangesController, PatientTagsController, PatientFilesController, PatientFileLinksController],
  providers:   [PatientsService, MedicalRecordService, PatientChangesService, PatientTagsService, PatientFilesService],
})
export class PatientsModule {}

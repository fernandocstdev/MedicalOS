import { PATIENT_FILE_CATEGORIES } from '@medicalos/types';
import { FileList, UploadForm } from '@/components/patient-files';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { PatientFile } from '@/lib/files';

interface Props {
  patientId:    string;
  files:        PatientFile[];
  timeZone:     string;
  /** Ve los archivos clínicos */
  seesClinical: boolean;
}

/** Todos los archivos del paciente que puede ver, también los de sus consultas. */
export function FilesCard({ patientId, files, timeZone, seesClinical }: Props) {
  return (
    <Card className="mt-4">
      <CardHeader><CardTitle>Archivos adjuntos</CardTitle></CardHeader>
      <CardContent className="flex flex-col gap-4">
        <FileList patientId={patientId} files={files} timeZone={timeZone}
          empty={seesClinical ? 'Sin archivos. Agrega estudios, consentimientos firmados o identificaciones.' : 'Sin archivos administrativos.'} />
        <UploadForm patientId={patientId} categories={PATIENT_FILE_CATEGORIES}
          hint="Los estudios, imágenes, documentos clínicos y consentimientos solo los ven Administrador, Médico y Enfermería. Los confidenciales, como los de psicología, se suben desde su consulta." />
      </CardContent>
    </Card>
  );
}

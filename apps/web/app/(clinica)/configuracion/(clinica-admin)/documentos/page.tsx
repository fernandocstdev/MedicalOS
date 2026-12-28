import { DocumentLetterhead } from '@/components/document-letterhead';
import { PageHeader } from '@/components/page-header';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { apiFetch } from '@/lib/api-client';
import { activeBranches, type Branch } from '@/lib/branches';
import { getMe } from '@/lib/session';
import { LogoField } from './logo-field';

/** Encabezado de recetas, órdenes y constancias. */
export default async function DocumentSettingsPage() {
  const [me, logo, branches] = await Promise.all([
    getMe(),
    apiFetch<{ logoUrl: string | null; available: boolean }>('/clinic/logo'),
    apiFetch<Branch[]>('/branches'),
  ]);
  const [branch = { name: me.tenant.name, address: null, phone: null }] = activeBranches(branches);

  return (
    <>
      <PageHeader title="Documentos" description="El logotipo que llevan tus recetas, órdenes de estudios y constancias." />
      <div className="flex max-w-3xl flex-col gap-4">
        {!logo.available && (
          <Alert>
            <AlertTitle>No se pueden subir archivos</AlertTitle>
            <AlertDescription>Falta configurar el almacenamiento de MedicalOS. Tus documentos se imprimen sin logotipo.</AlertDescription>
          </Alert>
        )}
        <Card>
          <CardHeader><CardTitle>Logotipo</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-5">
            <LogoField hasLogo={logo.logoUrl !== null} disabled={!logo.available} />
            <figure>
              <figcaption className="mb-2 text-sm font-medium">Así se ve el encabezado</figcaption>
              <div className="paper rounded-lg border p-5 text-sm">
                <DocumentLetterhead clinicName={me.tenant.name} logoUrl={logo.logoUrl} branch={branch}
                  provider={{ firstName: 'Nombre', lastName: 'del profesional', specialty: 'Especialidad', licenseNumber: '00000000', degreeInstitution: null }} />
              </div>
            </figure>
            <p className="text-sm text-muted-foreground">
              Los documentos ya emitidos conservan el logotipo que tenían. El domicilio y el teléfono se cambian en Sucursales.
            </p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}

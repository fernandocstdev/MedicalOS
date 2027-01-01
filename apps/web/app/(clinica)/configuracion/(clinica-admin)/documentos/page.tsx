import Link from 'next/link';
import { DocumentLetterhead } from '@/components/document-letterhead';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { apiFetch } from '@/lib/api-client';
import { activeBranches, type Branch } from '@/lib/branches';
import { getMe } from '@/lib/session';
import { SettingsHeader } from '../../settings-parts';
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
      <SettingsHeader title="Documentos" description="El logotipo que llevan tus recetas, órdenes de estudios y constancias." />
      {!logo.available && (
        <Alert>
          <AlertTitle>No se pueden subir archivos</AlertTitle>
          <AlertDescription>Falta configurar el almacenamiento de MedicalOS. Tus documentos se imprimen sin logotipo.</AlertDescription>
        </Alert>
      )}
      <LogoField hasLogo={logo.logoUrl !== null} disabled={!logo.available}>
        <div className="paper rounded-xl border p-5">
          <DocumentLetterhead clinicName={me.tenant.name} logoUrl={logo.logoUrl} branch={branch}
            provider={{ firstName: 'Nombre', lastName: 'del profesional', specialty: 'Especialidad', licenseNumber: '00000000', degreeInstitution: null }} />
        </div>
        <p className="mt-3 text-muted-foreground">
          Los documentos ya emitidos conservan el logotipo que tenían. El domicilio y el teléfono se cambian en <Link href="/configuracion/sucursales" className="link">Sucursales</Link>.
        </p>
      </LogoField>
    </>
  );
}

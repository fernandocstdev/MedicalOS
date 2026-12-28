import type { ClinicalDocument } from '@/lib/documents';
import { doctorName } from '@/lib/agenda';
import { formatPhone } from '@/lib/patients';

/** Encabezado de los documentos impresos: quién atiende a la izquierda, la clínica a la derecha. */
export function DocumentLetterhead({ clinicName, logoUrl, branch, provider }: Omit<ClinicalDocument['letterhead'], 'patient'>) {
  return (
    <header className="flex flex-wrap justify-between gap-x-8 gap-y-3 border-b pb-4">
      <div>
        <p className="text-lg font-semibold">{doctorName(provider)}</p>
        <p>{provider.specialty}</p>
        <p>Cédula profesional {provider.licenseNumber}{provider.degreeInstitution && ` · ${provider.degreeInstitution}`}</p>
      </div>
      <div className="sm:text-right">
        {/* Sin texto alternativo: el nombre de la clínica va debajo */}
        {/* eslint-disable-next-line @next/next/no-img-element -- enlace temporal de otro origen */}
        {logoUrl && <img src={logoUrl} alt="" className="mb-2 max-h-16 max-w-48 object-contain sm:ml-auto" />}
        <p className="font-semibold">{clinicName}</p>
        {branch.name !== clinicName && <p>{branch.name}</p>}
        {branch.address && <p>{branch.address}</p>}
        {branch.phone && <p className="tabular-nums">Tel. {formatPhone(branch.phone)}</p>}
      </div>
    </header>
  );
}

import { ArrowLeftIcon } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { hasRole, QUOTE_DISCOUNT_ROLES, QUOTE_MAX_VALID_DAYS, QUOTE_VALID_DAYS, QUOTE_WRITE_ROLES } from '@medicalos/types';
import { PageHeader } from '@/components/page-header';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { shiftDate, todayIn } from '@/lib/agenda';
import { ApiError, apiFetch } from '@/lib/api-client';
import { activeBranches, type Branch } from '@/lib/branches';
import type { QuoteOptions } from '@/lib/quotes';
import type { Service } from '@/lib/services';
import { getMe } from '@/lib/session';
import { loadPatient } from '../../load';
import { QuoteForm } from './quote-form';

export const metadata: Metadata = { title: 'Nuevo presupuesto' };

/** `null` si quien lo hace no es dentista, o la clínica no tiene. */
async function loadOptions(patientId: string): Promise<QuoteOptions | null> {
  try {
    return await apiFetch<QuoteOptions>(`/patients/${encodeURIComponent(patientId)}/quote-options`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) return null;
    throw error;
  }
}

/** Presupuesto a partir de lo planeado en el odontograma, más los conceptos que hagan falta. */
export default async function NewQuotePage(props: PageProps<'/pacientes/[id]/presupuestos/nuevo'>) {
  const { id } = await props.params;
  const [patient, me] = await Promise.all([loadPatient(id), getMe()]);
  if (!hasRole(me.user.role, QUOTE_WRITE_ROLES)) redirect(`/pacientes/${patient.id}`);
  const [options, services, branches] = await Promise.all([
    loadOptions(patient.id),
    apiFetch<Service[]>('/services'),
    apiFetch<Branch[]>('/branches').then(activeBranches),
  ]);
  const today = todayIn(me.tenant.timezone);

  return (
    <div className="max-w-3xl">
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href={`/pacientes/${patient.id}`}><ArrowLeftIcon /> Ficha del paciente</Link>
      </Button>
      <PageHeader title="Nuevo presupuesto" description={`${patient.firstName} ${patient.lastName}`} />
      {options ? (
        <Card>
          <CardContent>
            <QuoteForm
              patientId={patient.id}
              planned={options.planned}
              providers={options.providers.map((provider) => ({ id: provider.id, name: `${provider.firstName} ${provider.lastName}` }))}
              ownProviderId={options.providers.find((provider) => provider.id === me.user.providerId)?.id ?? null}
              services={services.filter((service) => service.isActive).map(({ id: serviceId, name, price }) => ({ id: serviceId, name, price }))}
              branches={branches.map(({ id: branchId, name }) => ({ id: branchId, name }))}
              canDiscount={hasRole(me.user.role, QUOTE_DISCOUNT_ROLES)}
              validity={{ initial: shiftDate(today, QUOTE_VALID_DAYS), min: today, max: shiftDate(today, QUOTE_MAX_VALID_DAYS) }}
            />
          </CardContent>
        </Card>
      ) : (
        <Alert variant="destructive">
          <AlertDescription>Los presupuestos los firma un dentista. Registra a un médico con especialidad dental para poder hacerlos.</AlertDescription>
        </Alert>
      )}
    </div>
  );
}

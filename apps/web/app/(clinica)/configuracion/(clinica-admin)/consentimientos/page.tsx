import { ChevronRightIcon, PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { apiFetch } from '@/lib/api-client';
import type { ConsentTemplate } from '@/lib/documents';

/** Textos de consentimiento informado que se emiten desde la consulta. */
export default async function ConsentsPage() {
  const templates = await apiFetch<ConsentTemplate[]>('/consent-templates');
  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Consentimientos"
        description="Los textos que el médico elige en la consulta, ajusta para el paciente e imprime para firma. Los ya emitidos no cambian."
        actions={<Button asChild><Link href="/configuracion/consentimientos/nuevo"><PlusIcon /> Nuevo consentimiento</Link></Button>}
      />
      <Card>
        <CardContent>
          {templates.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sin consentimientos. Crea el primero, por ejemplo “Extracción dental” o “Cirugía menor”.</p>
          ) : (
            <ul className="flex flex-col divide-y">
              {templates.map(({ id, title, procedure }) => (
                <li key={id}>
                  <Link href={`/configuracion/consentimientos/${id}`} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:bg-muted/50">
                    <span className="min-w-0">
                      <span className="block font-medium wrap-anywhere">{title}</span>
                      <span className="line-clamp-1 text-muted-foreground">{procedure}</span>
                    </span>
                    <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

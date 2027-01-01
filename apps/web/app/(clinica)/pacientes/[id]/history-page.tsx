import { ChevronLeftIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import type { Patient } from '@/lib/patients';
import { PanelLink } from '../panel-link';

/** Un historial del paciente: ocupa el lugar de la ficha, con la lista a la izquierda, y regresa a ella. */
export function HistoryPage({ patient, title, children }: { patient: Patient; title: string; children: ReactNode }) {
  return (
    <article className="relative h-full overflow-y-auto px-4 pt-3 pb-10 sm:px-6 md:px-8 xl:px-11 xl:pt-6">
      <div className="mx-auto flex max-w-170 flex-col gap-6.5">
        <header className="flex flex-col gap-2">
          <Button asChild variant="ghost" size="sm" className="-ml-2.5 max-w-full self-start">
            <PanelLink href={`/pacientes/${patient.id}`} view="datos"><ChevronLeftIcon /><span className="truncate">{patient.firstName} {patient.lastName}</span></PanelLink>
          </Button>
          <div>
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-balance">{title}</h1>
            <p className="text-muted-foreground tabular-nums">Expediente {String(patient.recordNumber).padStart(5, '0')}</p>
          </div>
        </header>
        {children}
      </div>
    </article>
  );
}

/** Aviso al pie de una lista que llegó a su tope. */
export const LimitNote = ({ count, limit }: { count: number; limit: number }) =>
  (count >= limit ? <p className="mt-2 text-xs text-muted-foreground">Se muestran los {limit} más recientes.</p> : null);

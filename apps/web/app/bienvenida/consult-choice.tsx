'use client';

import { ClipboardListIcon, StethoscopeIcon } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { StepActions, StepNav } from '@/components/onboarding-shell';
import { ChoiceCard } from '@/components/option-card';
import { Button } from '@/components/ui/button';

/** Paso 2: quien da consulta llena su perfil; quien solo administra sigue, sin guardar nada. */
export function ConsultChoice({ backHref, nextHref, children }: { backHref: string; /** Si no da consulta */ nextHref: string; children: ReactNode }) {
  const [attends, setAttends] = useState(true);
  return (
    <div className="flex flex-col gap-8">
      <fieldset>
        <legend className="sr-only">¿Das consulta?</legend>
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
          <ChoiceCard name="attends" value="yes" checked={attends} onSelect={() => setAttends(true)}
            icon={StethoscopeIcon} title="Sí, atiendo pacientes" description="Completa tu perfil de médico." />
          <ChoiceCard name="attends" value="no" checked={!attends} onSelect={() => setAttends(false)}
            icon={ClipboardListIcon} title="No, solo administro" description="Después podrás invitar a los médicos." />
        </div>
      </fieldset>
      {/* Oculto y no quitado: conserva lo escrito si cambia de opción */}
      <div hidden={!attends}>{children}</div>
      {!attends && (
        <StepActions nav={<StepNav backHref={backHref} />}><Button asChild><Link href={nextHref}>Continuar</Link></Button></StepActions>
      )}
    </div>
  );
}

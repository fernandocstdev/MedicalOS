'use client';

import Link from 'next/link';
import { AllergyChip } from '@/components/allergy-chip';
import { Fact, Facts, Section } from '@/components/section';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { STATUS_TEXT, type MedicalRecord } from '@/lib/medical-record';
import { AllergiesList, MedicationsList } from './medical-lists';

const unlessListed = (kind: 'allergies' | 'medications', status: MedicalRecord['allergyStatus']) => STATUS_TEXT[kind][status === 'NONE' ? 'NONE' : 'UNKNOWN'];

/** Lo que hay que saber antes de atender. Alergias y medicamentos se corrigen en un panel, sin salir de la ficha. */
export function MedicalSummary({ patientId, medical }: { patientId: string; medical: MedicalRecord }) {
  const { allergies, medications, allergyStatus, medicationStatus } = medical;
  return (
    <Section title="Información médica" action={
      <Sheet>
        <SheetTrigger asChild><Button variant="ghost" size="sm" className="-mr-2.5">Editar</Button></SheetTrigger>
        <SheetContent>
          <div className="flex min-h-0 flex-col gap-6.5 overflow-y-auto p-6 text-sm">
            <div className="pr-10">
              <SheetTitle className="text-lg font-semibold tracking-[-0.01em]">Información médica</SheetTitle>
              <SheetDescription className="text-xs text-muted-foreground">
                Las enfermedades se editan en <Link href={`/pacientes/${patientId}/antecedentes`} className="link">Antecedentes</Link>.
              </SheetDescription>
            </div>
            <AllergiesList patientId={patientId} status={allergyStatus} allergies={allergies} />
            <MedicationsList patientId={patientId} status={medicationStatus} medications={medications} />
          </div>
        </SheetContent>
      </Sheet>
    }>
      <MedicalFacts medical={medical} />
    </Section>
  );
}

/** Alergias, medicamentos y enfermedades: lo que se tiene a la vista en la ficha y al atender. */
export function MedicalFacts({ medical }: { medical: MedicalRecord }) {
  const { allergies, medications, history, allergyStatus, medicationStatus } = medical;
  return (
    <Facts>
      <Fact label="Alergias">
        {allergies.length === 0 ? unlessListed('allergies', allergyStatus) : (
          <span className="flex flex-wrap gap-1.5 sm:justify-end">
            {allergies.toSorted((a, b) => Number(b.severity === 'SEVERE') - Number(a.severity === 'SEVERE'))
              .map(({ id, substance, severity }) => <AllergyChip key={id}>{substance}{severity === 'SEVERE' && ', grave'}</AllergyChip>)}
          </span>
        )}
      </Fact>
      <Fact label="Medicamentos">
        {medications.length === 0 ? unlessListed('medications', medicationStatus) : (
          <ul className="sm:text-right">{medications.map(({ id, name, dosage }) => <li key={id}>{[name, dosage].filter(Boolean).join(' ')}</li>)}</ul>
        )}
      </Fact>
      <Fact label="Enfermedades">{history?.chronicConditions ? <span className="whitespace-pre-line">{history.chronicConditions}</span> : 'Sin registro'}</Fact>
    </Facts>
  );
}

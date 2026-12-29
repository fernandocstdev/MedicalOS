import { Field, FieldLabel } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';

export interface BranchOption { id: string; name: string }

/** Sucursal cuyo domicilio se imprime; con una sola no se pregunta. */
export function BranchField({ value, onChange, branches, hasAppointment, disabled }: {
  value: string; onChange: (id: string) => void; branches: BranchOption[]; hasAppointment: boolean; disabled: boolean;
}) {
  if (branches.length < 2) return null;
  return (
    <Field>
      <FieldLabel htmlFor="branchId">Domicilio que se imprime</FieldLabel>
      <NativeSelect id="branchId" value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)} className="w-full">
        <NativeSelectOption value="">{hasAppointment ? 'El de la cita' : 'Selecciona…'}</NativeSelectOption>
        {branches.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
      </NativeSelect>
    </Field>
  );
}

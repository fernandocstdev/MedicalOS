'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';

interface Props {
  providers:  { id: string; name: string }[];
  value:      string;
  /** Opción "Todos los médicos" (vista de día) */
  allowAll?:  boolean;
}

/** Selector de médico que actualiza la URL al cambiar, conservando la vista y la fecha. */
export function ProviderPicker({ providers, value, allowAll }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  return (
    <NativeSelect
      aria-label="Médico"
      value={value}
      className="w-full sm:w-64"
      onChange={(event) => {
        const next = new URLSearchParams(params);
        next.set('medico', event.target.value);
        router.push(`${pathname}?${next}`);
      }}
    >
      {allowAll && <NativeSelectOption value="todos">Todos los médicos</NativeSelectOption>}
      {providers.map((provider) => (
        <NativeSelectOption key={provider.id} value={provider.id}>{provider.name}</NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

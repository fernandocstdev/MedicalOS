'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';

interface Props {
  /** Parámetro de la URL que cambia (`medico`, `sucursal`, `vista`) */
  param:   string;
  label:   string;
  options: { value: string; label: string }[];
  value:   string;
}

/** Selector que actualiza un parámetro de la URL al cambiar, conservando la vista y la fecha. */
export function UrlSelect({ param, label, options, value }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  return (
    <NativeSelect
      aria-label={label}
      value={value}
      size="sm"
      className="w-full sm:w-auto sm:max-w-64 [&_select]:border-transparent [&_select]:bg-muted"
      onChange={(event) => {
        const next = new URLSearchParams(params);
        next.set(param, event.target.value);
        router.push(`${pathname}?${next}`, { scroll: false });
      }}
    >
      {options.map((option) => (
        <NativeSelectOption key={option.value} value={option.value}>{option.label}</NativeSelectOption>
      ))}
    </NativeSelect>
  );
}

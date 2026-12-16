'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useTransition } from 'react';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { cn } from '@/lib/utils';

interface Props {
  /** Parámetro de la URL que cambia; la primera opción es la que vale sin parámetro */
  param:   string;
  label:   string;
  options: readonly { value: string; label: string }[];
  value:   string;
}

/** Periodo de una tarjeta del inicio. Cambia solo esa tarjeta, sin mover la página. */
export function PeriodSelect({ param, label, options, value }: Props) {
  const router = useRouter();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  return (
    <NativeSelect aria-label={label} value={value}
      className={cn('shrink-0 [&_select]:h-9 pointer-coarse:[&_select]:h-11 [&_select]:rounded-lg [&_select]:border-border/60 [&_select]:bg-muted/50 [&_select]:pr-8 [&_select]:pl-3 [&_select]:text-[13px] [&_select]:text-foreground/80 [&>svg]:text-foreground/80', pending && 'opacity-60')}
      onChange={({ target }) => {
        const next = new URLSearchParams(params);
        if (target.value === options[0].value) next.delete(param); else next.set(param, target.value);
        startTransition(() => router.replace(next.size > 0 ? `/?${next}` : '/', { scroll: false }));
      }}>
      {options.map((option) => <NativeSelectOption key={option.value} value={option.value}>{option.label}</NativeSelectOption>)}
    </NativeSelect>
  );
}

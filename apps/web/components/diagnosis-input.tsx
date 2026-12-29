'use client';

import { useId, useState, type KeyboardEvent } from 'react';
import { Input } from '@/components/ui/input';
import { suggestDiagnoses, type FrequentDiagnosis } from '@/lib/encounters';
import { cn } from '@/lib/utils';

interface Props {
  label:     string;
  value:     string;
  /** Los que el médico ya usó, los más usados primero */
  options:   FrequentDiagnosis[];
  invalid?:  boolean;
  className?: string;
  inputClassName?: string;
  onChange:  (description: string) => void;
  onPick:    (diagnosis: FrequentDiagnosis) => void;
}

/** Texto libre que sugiere los diagnósticos ya usados; elegir uno llena también su código. */
export function DiagnosisInput({ label, value, options, invalid, className, inputClassName, onChange, onPick }: Props) {
  const listId = useId();
  const [open, setOpen]     = useState(false);
  const [active, setActive] = useState(-1);
  const found = open ? suggestDiagnoses(options, value) : [];
  const shown = found.length > 0;

  const show = (next: boolean) => { setOpen(next); setActive(-1); };
  const pick = (item: FrequentDiagnosis) => { onPick(item); show(false); };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!shown) { show(true); return; }
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current) => (current === -1 && step === -1 ? found.length - 1 : (current + step + found.length) % found.length));
    } else if (event.key === 'Enter' && found[active]) {
      event.preventDefault();
      pick(found[active]);
    } else if (event.key === 'Escape' && shown) {
      event.preventDefault();
      show(false);
    }
  };

  return (
    <div className={cn('relative', className)}>
      <Input className={inputClassName} aria-label={label} value={value} maxLength={300} placeholder="Diagnóstico" autoComplete="off" aria-invalid={invalid ? true : undefined}
        role="combobox" aria-autocomplete="list" aria-expanded={shown} aria-controls={shown ? listId : undefined}
        aria-activedescendant={found[active] ? `${listId}-${active}` : undefined}
        onFocus={() => show(true)} onBlur={() => show(false)} onKeyDown={onKeyDown}
        onChange={(event) => { onChange(event.target.value); show(true); }} />
      {shown && (
        <div className="absolute inset-x-0 top-full z-20 mt-1 rounded-xl border bg-popover p-1.5 text-popover-foreground shadow-sm">
          <p aria-hidden className="px-2.5 pt-1 pb-1.5 text-xs text-muted-foreground">Los que más usas</p>
          <ul id={listId} role="listbox" aria-label="Diagnósticos que más usas">
            {found.map((item, index) => (
              // `mousedown` quitaría el foco del campo y cerraría la lista antes del clic
              <li key={`${item.cie10Code}|${item.description}`} id={`${listId}-${index}`} role="option" aria-selected={index === active}
                onMouseDown={(event) => event.preventDefault()} onClick={() => pick(item)} onMouseEnter={() => setActive(index)}
                className={cn('flex min-h-9 cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-sm pointer-coarse:min-h-11',
                  index === active && 'bg-muted')}>
                <span className="min-w-0 wrap-anywhere">{item.description}</span>
                {item.cie10Code && <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{item.cie10Code}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

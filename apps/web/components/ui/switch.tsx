import { cn } from '@/lib/utils';

/** Interruptor: se aplica al momento, sin botón de guardar. Necesita `aria-label` o `aria-labelledby`. */
export function Switch({ checked, onCheckedChange, className, ...props }: Omit<React.ComponentProps<'button'>, 'onChange'> & { checked: boolean; onCheckedChange: (checked: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onCheckedChange(!checked)}
      className={cn('relative h-5.5 w-9.5 shrink-0 cursor-pointer rounded-full bg-input transition-colors duration-150 outline-none after:absolute after:-inset-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid disabled:cursor-default disabled:opacity-50 aria-checked:bg-primary', className)}
      {...props}>
      <span aria-hidden className={cn('absolute top-0.5 left-0.5 size-4.5 rounded-full bg-white shadow-xs transition-transform duration-150 motion-reduce:transition-none dark:bg-panel', checked ? 'translate-x-4' : 'dark:bg-foreground')} />
    </button>
  );
}

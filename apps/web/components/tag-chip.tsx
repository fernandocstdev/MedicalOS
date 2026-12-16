/** Etiqueta de un paciente. */
export function TagChip({ name }: { name: string }) {
  return <span className="max-w-full truncate rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-accent-foreground">{name}</span>;
}

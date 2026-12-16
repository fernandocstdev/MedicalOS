/** `25000` → `25 k` */
export const compactNumber = new Intl.NumberFormat('es-MX', { notation: 'compact', maximumFractionDigits: 1 });

/** Cortes redondos de un eje, de 0 a cubrir el máximo: 0, 5 mil, 10 mil… `minStep`: 1 para contar cosas enteras. */
export function axis(max: number, minStep = 0): number[] {
  const rough = max / 4 || 1;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step  = Math.max([1, 2, 2.5, 5, 10].map((factor) => factor * power).find((value) => value >= rough) ?? rough, minStep);
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, index) => index * step);
}

export interface Service {
  id:              string;
  name:            string;
  description:     string | null;
  durationMinutes: number;
  /** Pesos con 2 decimales (`"600.00"`) */
  price:           string;
  isActive:        boolean;
  providerIds:     string[];
}

const currency = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

/** `"1250.5"` → `$1,250.50` */
export const formatPrice = (price: string | number) => currency.format(Number(price));

/** Para leerse de un vistazo, sin centavos: `$3,444`, `$3.4 M` */
export const formatShortPrice = (value: number) => (Math.abs(value) >= 1_000_000
  ? `$${(value / 1_000_000).toLocaleString('es-MX', { maximumFractionDigits: 1 })} M`
  : value.toLocaleString('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }));

/** 45 → `45 min`; 90 → `1 h 30 min` */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest  = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

/** Servicios activos que ofrece un médico, para agendar. */
export const servicesOf = (services: Service[], providerId: string) =>
  services.filter((service) => service.isActive && service.providerIds.includes(providerId));

import { SectionTabs } from '@/components/section-tabs';

export function AgendaTabs() {
  return (
    <SectionTabs
      label="Secciones de la agenda"
      tabs={[{ href: '/agenda', label: 'Calendario', exact: true }, { href: '/agenda/medicos', label: 'Médicos' }]}
    />
  );
}

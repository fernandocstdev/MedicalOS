import { OrganizationList } from '@clerk/nextjs';

/** Cada clínica es una organización de Clerk; la API exige una organización activa. */
export default function SelectClinicPage() {
  return <OrganizationList hidePersonal afterSelectOrganizationUrl="/" afterCreateOrganizationUrl="/" />;
}

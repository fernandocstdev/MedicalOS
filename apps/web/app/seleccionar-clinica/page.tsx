import { OrganizationList } from '@clerk/nextjs';

/** Cada clínica es una organización de Clerk; la API exige una organización activa. */
export default function SelectClinicPage() {
  return (
    <main className="grid min-h-svh place-items-center p-4">
      <OrganizationList hidePersonal afterSelectOrganizationUrl="/" afterCreateOrganizationUrl="/" />
    </main>
  );
}

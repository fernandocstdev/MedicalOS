import { UserButton } from '@clerk/nextjs';
import { auth } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { ApiError, apiFetch } from '../lib/api-client';

interface MeResponse {
  user:   { firstName: string; lastName: string; role: string };
  tenant: { name: string; slug: string };
}

const ACCESS_ERRORS: Record<number, string> = {
  403: 'Tu cuenta no tiene acceso a esta clínica.',
  404: 'No encontramos esta clínica. Revisa la dirección.',
};

export default async function HomePage() {
  const { orgId } = await auth();
  if (!orgId) redirect('/seleccionar-clinica');

  let me: MeResponse;
  try {
    me = await apiFetch<MeResponse>('/me');
  } catch (error) {
    if (error instanceof ApiError && ACCESS_ERRORS[error.status]) {
      return <main><p>{ACCESS_ERRORS[error.status]}</p></main>;
    }
    throw error;
  }

  return (
    <main>
      <UserButton />
      <h1>{me.tenant.name}</h1>
      <p>{me.user.firstName} {me.user.lastName} · {me.user.role}</p>
    </main>
  );
}

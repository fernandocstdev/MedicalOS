import { ArrowLeftIcon } from 'lucide-react';
import Link from 'next/link';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { inviteUser } from '../actions';
import { UserForm } from '../user-form';

export default function InviteUserPage() {
  return (
    <div className="max-w-2xl">
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link href="/configuracion/usuarios"><ArrowLeftIcon /> Usuarios</Link>
      </Button>
      <PageHeader title="Invitar a alguien" description="Recibirá un correo para crear su cuenta. Entra con el rol que elijas aquí." />
      <UserForm
        action={inviteUser}
        initial={{ firstName: '', lastName: '', email: '', role: '' }}
        submitLabel="Enviar invitación"
        withEmail
        cancelHref="/configuracion/usuarios"
      />
    </div>
  );
}

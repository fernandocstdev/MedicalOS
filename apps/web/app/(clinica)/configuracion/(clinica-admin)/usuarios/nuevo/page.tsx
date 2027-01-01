import { SettingsHeader } from '../../../settings-parts';
import { inviteUser } from '../actions';
import { UserForm } from '../user-form';

export default function InviteUserPage() {
  return (
    <>
      <SettingsHeader back={{ href: '/configuracion/usuarios', label: 'Usuarios' }} title="Invitar a alguien" description="Cada persona entra con su propia cuenta y el rol que elijas aquí." />
      <UserForm
        action={inviteUser}
        initial={{ firstName: '', lastName: '', email: '', role: '' }}
        submitLabel="Enviar invitación"
        withEmail
        cancelHref="/configuracion/usuarios"
      />
    </>
  );
}

'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import type { Patient } from '../../../lib/patients';
import type { PatientFormState } from './actions';

interface Props {
  action:     (prev: PatientFormState, formData: FormData) => Promise<PatientFormState>;
  patient?:   Patient;
  cancelHref: string;
}

export function PatientForm({ action, patient, cancelHref }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const isNew = !patient;
  const value = (field: keyof Patient) => state.values?.[field] ?? (patient?.[field] as string | null) ?? '';
  const error = (field: string) => state.fieldErrors?.[field];

  const field = (name: keyof Patient, label: string, input: React.ReactNode, hint?: string) => (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      {input}
      {hint && !error(name) && <span className="hint">{hint}</span>}
      {error(name) && <span className="error" id={`${name}-error`}>{error(name)}</span>}
    </div>
  );
  const inputProps = (name: keyof Patient) => ({
    id: name, name, defaultValue: value(name),
    'aria-invalid': error(name) ? true : undefined,
    'aria-describedby': error(name) ? `${name}-error` : undefined,
  });

  return (
    // key: remonta los campos con los valores devueltos tras un error del servidor
    <form action={formAction} className="card" key={JSON.stringify(state.values ?? {})} noValidate>
      {state.formError && <p className="alert" role="alert">{state.formError}</p>}
      <div className="form-grid">
        {field('firstName', 'Nombre(s)', <input {...inputProps('firstName')} required maxLength={100} autoComplete="off" />)}
        {field('lastName', 'Apellidos', <input {...inputProps('lastName')} required maxLength={100} autoComplete="off" />)}
        {field('dateOfBirth', 'Fecha de nacimiento', <input {...inputProps('dateOfBirth')} type="date" required />)}
        {field('sex', 'Sexo', (
          <select {...inputProps('sex')} required>
            <option value="" disabled>Selecciona…</option>
            <option value="FEMALE">Femenino</option>
            <option value="MALE">Masculino</option>
            <option value="OTHER">Otro</option>
          </select>
        ))}
        {field('phone', 'Teléfono', <input {...inputProps('phone')} type="tel" required inputMode="tel" />, '10 dígitos')}
        {field('email', 'Correo', <input {...inputProps('email')} type="email" />, 'Opcional')}
        {field('curp', 'CURP', <input {...inputProps('curp')} maxLength={18} style={{ textTransform: 'uppercase' }} />, 'Opcional, 18 caracteres')}
      </div>

      {isNew && (
        <>
          <div className="checkbox">
            <input
              type="checkbox" id="privacyConsent" name="privacyConsent" required
              aria-invalid={error('privacyConsent') ? true : undefined}
              aria-describedby={error('privacyConsent') ? 'privacyConsent-error' : undefined}
            />
            <label htmlFor="privacyConsent">El paciente recibió el aviso de privacidad y otorgó su consentimiento para el tratamiento de sus datos.</label>
          </div>
          {error('privacyConsent') && <p className="field"><span className="error" id="privacyConsent-error">{error('privacyConsent')}</span></p>}
        </>
      )}

      <div className="form-actions">
        <Link href={cancelHref} className="btn">Cancelar</Link>
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? 'Guardando…' : isNew ? 'Registrar paciente' : 'Guardar cambios'}
        </button>
      </div>
    </form>
  );
}

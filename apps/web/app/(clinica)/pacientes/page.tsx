import Form from 'next/form';
import Link from 'next/link';
import { apiFetch } from '../../../lib/api-client';
import { ageFrom, formatPhone, SEX_LABELS, type PatientPage } from '../../../lib/patients';

const PAGE_SIZE = 20;

export default async function PatientsPage(props: PageProps<'/pacientes'>) {
  const params = await props.searchParams;
  const q    = typeof params.q === 'string' ? params.q.trim() : '';
  const page = Math.max(1, Number(params.page) || 1);

  const query = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
  if (q) query.set('q', q);
  const data = await apiFetch<PatientPage>(`/patients?${query}`);

  const totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
  const pageHref = (target: number) => `/pacientes?${new URLSearchParams({ ...(q ? { q } : {}), page: String(target) })}`;

  return (
    <>
      <div className="page-header">
        <h1>Pacientes</h1>
        <Link href="/pacientes/nuevo" className="btn btn-primary">+ Registrar paciente</Link>
      </div>

      <Form action="/pacientes" className="search" role="search">
        <input name="q" defaultValue={q} placeholder="Buscar por nombre, apellido, teléfono o CURP" aria-label="Buscar pacientes" />
        <button type="submit" className="btn">Buscar</button>
      </Form>

      <div className="card" style={{ padding: 0 }}>
        {data.items.length === 0 ? (
          <div className="empty">
            {q ? <p>No encontramos pacientes para “{q}”.</p> : <p>Aún no hay pacientes registrados.</p>}
            {!q && <Link href="/pacientes/nuevo" className="btn btn-primary">Registrar el primero</Link>}
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>Paciente</th><th>Edad</th><th className="hide-sm">Sexo</th><th>Teléfono</th></tr>
              </thead>
              <tbody>
                {data.items.map((patient) => (
                  <tr key={patient.id}>
                    <td><Link href={`/pacientes/${patient.id}`}>{patient.lastName}, {patient.firstName}</Link></td>
                    <td>{ageFrom(patient.dateOfBirth)} años</td>
                    <td className="hide-sm">{SEX_LABELS[patient.sex]}</td>
                    <td>{formatPhone(patient.phone)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {data.total > 0 && (
        <nav className="pagination" aria-label="Paginación">
          <span className="muted">{data.total} paciente{data.total === 1 ? '' : 's'} · página {page} de {totalPages}</span>
          <span style={{ display: 'flex', gap: 8 }}>
            {page > 1 && <Link className="btn" href={pageHref(page - 1)}>← Anterior</Link>}
            {page < totalPages && <Link className="btn" href={pageHref(page + 1)}>Siguiente →</Link>}
          </span>
        </nav>
      )}
    </>
  );
}

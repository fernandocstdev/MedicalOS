// API ficticia de la agenda y las listas de médicos y pacientes: el subdominio de la clínica (x-tenant-slug) elige el juego de datos.
// Arranca con `pnpm dev:agenda-fixture`. Escucha solo en 127.0.0.1; todos los datos son inventados.
import http from 'node:http';

const TZ = 'America/Mexico_City'; // UTC-6 todo el año
const uid = (kind, n) => `${String(kind).padStart(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`;
const today = new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
const shift = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const at = (d, hhmm) => new Date(`${d}T${hhmm}:00-06:00`).toISOString();
const plus = (iso, min) => new Date(Date.parse(iso) + min * 6e4).toISOString();
const hm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const mins = (t) => t.split(':').reduce((h, m) => Number(h) * 60 + Number(m));
const local = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(iso));

function build(slug) {
  const worst = slug === 'peor', huge = slug === 'mil';
  const doctors = worst ? [
    ['María de los Ángeles Guadalupe', 'Fernández de Córdoba y Hernández-Villaseñor', 'Otorrinolaringología y Cirugía de Cabeza y Cuello Pediátrica', 20],
    ['Jo', 'Li', 'Gastroenterología', 5],
    ['José', 'Ñúñez', 'Psicología clínica', 240],
    ['Đặng Thị', 'Ngọc Hân', 'Medicina general', 30],
  ] : huge ? Array.from({ length: 24 }, (_, i) => [`Médico ${i + 1}`, 'García López', 'Medicina general', 15])
    : [['Laura', 'Méndez', 'Pediatría', 30], ['Carlos', 'Ruiz', 'Medicina general', 30]];
  const providers = slug === 'vacia' ? [] : doctors.map(([firstName, lastName, specialty, defaultDuration], i) => ({
    id: uid(1, i + 1), userId: uid(2, i + 1), firstName, lastName, specialty, licenseNumber: String(10000000 + i), degreeInstitution: null, defaultDuration,
    status: worst || huge ? ['ACTIVE', 'NO_SCHEDULE', 'ABSENT'][i % 3] : 'ACTIVE' }));
  const branch = (n, name, rooms) => ({ id: uid(3, n), name, address: null, phone: null, isActive: true, rooms: rooms.map((r, i) => ({ id: uid(4, n * 10 + i), name: r, isActive: true })) });
  const branches = worst
    ? [branch(1, 'Centro Médico de Especialidades Pediátricas «Nuestra Señora de Guadalupe» — Torre B, Naucalpan de Juárez', ['Consultorio de Exploración y Procedimientos Menores 2, piso 14', 'Consultorio 2']), branch(2, 'Sur', ['1'])]
    : [branch(1, 'Centro', slug === 'demo' ? ['Consultorio 1', 'Consultorio 2'] : [])];
  // día -> turnos
  const windows = (p, i, date) => {
    const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
    if (!worst && !huge && (dow === 0 || dow === 6)) return [];
    const b = branches[worst && i > 1 ? 1 : 0];
    const w = (startTime, endTime) => ({ startTime, endTime, branchId: b.id, roomId: worst && i === 3 ? null : b.rooms[Math.min(i, b.rooms.length - 1)]?.id ?? null });
    if (worst) return [[w('07:00', '15:00'), w('16:00', '20:00')], [w('07:00', '09:00')], [w('08:00', '20:00')], [w('08:00', '14:00')]][i];
    // Jornada larga: para ver la línea de la hora actual casi a cualquier hora
    if (slug === 'una') return [w('06:00', '23:30')];
    return huge ? [w('08:00', '20:00')] : [w('09:00', '14:00'), w('16:00', '19:00')];
  };
  const people = worst ? [
    ['Aleksandra Guadalupe', 'Wiśniewska-Kowalczyk de la Garza y Montemayor'], ['J', 'O'], ['María José de los Ángeles', 'Fernández de Lizardi y Gutiérrez-Altamirano'], ['Đặng Thị', 'Ngọc Hân'],
    ['نور الهدى', 'عبد الرحمن'], ['王秀英', '王'], ["Seán", "O'Brien-Ó Súilleabháin"], ['👩🏽‍💻 Priya', 'Nair'], ['Juan', 'Pérez'], ['Juan', 'Pérez'], ['<b>Ana</b>', '&amp; López'],
  ] : [['Sofía', 'Ramírez'], ['Juan', 'Pérez'], ['Ana', 'López'], ['Diego', 'Torres'], ['Elena', 'Cruz']];
  const longReason = 'Dolor abdominal recurrente desde hace tres semanas, con pérdida de apetito y dos visitas a urgencias. Trae estudios: https://example.com/estudios/9f8e7d6c5b4a4c3d8e2f1a0b9c8d7e6f9f8e7d6c5b4a4c3d8e2f1a0b9c8d7e6f9f8e7d6c5b4a';
  const services = worst ? [
    { id: uid(6, 1), name: 'Valoración prequirúrgica otorrinolaringológica pediátrica con nasofibroendoscopia flexible y audiometría', description: longReason, durationMinutes: 60, price: '999999.99', isActive: true, providerIds: providers.map((p) => p.id) },
    { id: uid(6, 2), name: 'Revisión', description: null, durationMinutes: 5, price: '0.00', isActive: true, providerIds: providers.map((p) => p.id) }]
    : [{ id: uid(6, 1), name: 'Consulta', description: null, durationMinutes: 30, price: '600.00', isActive: true, providerIds: providers.map((p) => p.id) }];
  const appts = [];
  const add = (pi, date, time, dur, status, extra = {}) => {
    const p = providers[pi]; const n = appts.length; const [firstName, lastName] = people[n % people.length]; const startsAt = at(date, time);
    const win = windows(p, pi, date).find((w) => w.startTime <= time && time < w.endTime) ?? { branchId: branches[0].id, roomId: null };
    const b = branches.find((x) => x.id === win.branchId); const r = b.rooms.find((x) => x.id === win.roomId);
    appts.push({ id: uid(5, n + 1), startsAt, endsAt: plus(startsAt, dur), status, reason: worst ? longReason : 'Revisión', arrivedAt: null, cancelledAt: status === 'CANCELLED' ? startsAt : null,
      cancellationReason: status === 'CANCELLED' ? longReason : null, createdAt: startsAt, provider: { id: p.id, firstName: p.firstName, lastName: p.lastName, specialty: p.specialty },
      patient: { id: uid(7, n % people.length + 1), firstName, lastName, phone: '5512345678' }, branch: { id: b.id, name: b.name }, room: r ? { id: r.id, name: r.name } : null,
      service: worst ? services[0] : null, encounter: null, ...extra });
  };
  if (slug === 'demo') { add(0, today, '09:00', 30, 'CONFIRMED'); add(0, today, '10:30', 30, 'WAITING'); add(1, today, '09:30', 30, 'PENDING'); add(1, today, '12:00', 60, 'IN_PROGRESS'); add(0, shift(today, 1), '11:00', 30, 'PENDING');
    // Un mes con días llenos, ligeros y vacíos
    for (let d = -24; d <= 24; d++) {
      const day = shift(today, d); const n = Math.abs(d * 7) % 6;
      if (d === 0 || d === 1 || !windows(providers[0], 0, day).length) continue;
      for (let k = 0; k < n; k++) add(k % 2, day, hm(540 + k * 60), k === 3 ? 60 : 30, d < 0 ? ['COMPLETED', 'COMPLETED', 'NO_SHOW', 'CANCELLED'][k % 4] : ['CONFIRMED', 'PENDING'][k % 2]);
    } }
  if (slug === 'una') add(0, today, '10:00', 30, 'PENDING');
  if (worst) {
    const S = ['PENDING', 'CONFIRMED', 'WAITING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW'];
    for (const [i, t] of ['07:00', '07:20', '07:40', '08:00', '08:20', '08:40', '09:00'].entries()) add(0, today, t, 20, S[i]);
    add(0, today, '10:00', 60, 'WAITING');
    // Horario que luego se recortó: la cita quedó en una hora sin turno
    add(0, today, '15:20', 20, 'CONFIRMED');
    for (const [i, t] of ['07:00', '07:05', '07:10', '07:20'].entries()) add(1, today, t, i === 3 ? 10 : 5, S[i]);
    add(1, today, '08:00', 15, 'CONFIRMED');
    add(2, today, '08:00', 240, 'IN_PROGRESS');
    add(3, today, '08:00', 30, 'PENDING'); add(3, today, '08:30', 30, 'PENDING');
    for (let d = 1; d < 5; d++) add(0, shift(today, -d), '07:00', 20, S[d]);
  }
  if (huge) for (let i = 0; i < 24; i++) for (let m = 480; m < 480 + 42 * 15; m += 15) add(i, today, hm(m), 15, ['PENDING', 'CONFIRMED', 'WAITING'][m % 3]);
  const blocks = (i, date) => worst && i === 0 ? [{ id: uid(8, 1), startsAt: at(date, '11:20'), endsAt: at(date, '11:40'), reason: 'Sesión extraordinaria del Comité de Ética e Investigación Hospitalaria, en línea, con asistencia obligatoria' }]
    : worst && i === 2 ? [{ id: uid(8, 2), startsAt: at(shift(date, -30), '00:00'), endsAt: at(shift(date, 300), '00:00'), reason: 'Licencia por maternidad' }]
    : worst && i === 3 ? [{ id: uid(8, 3), startsAt: at(date, '10:00'), endsAt: at(date, '10:05'), reason: null }] : [];
  const availability = (p, date, branchId, duration) => {
    const i = providers.indexOf(p);
    const schedule = windows(p, i, date).filter((w) => !branchId || w.branchId === branchId);
    const day = blocks(i, date);
    const busy = [...day, ...appts.filter((a) => a.provider.id === p.id && a.status !== 'CANCELLED')];
    const slots = [];
    for (const w of schedule) for (let m = mins(w.startTime); m + duration <= mins(w.endTime); m += duration) {
      const startsAt = at(date, hm(m)), endsAt = plus(startsAt, duration);
      if (busy.some((b) => b.startsAt < endsAt && b.endsAt > startsAt)) continue;
      if (slug === 'mil' && startsAt < new Date().toISOString()) continue;
      slots.push({ startsAt, endsAt, branchId: w.branchId, roomId: w.roomId });
    }
    return { providerId: p.id, date, timeZone: TZ, durationMinutes: duration, schedule, blocks: day, slots };
  };
  // Etiquetas y lista de pacientes: en `mil` hay páginas de sobra; en `vacia`, ninguno
  const tags = (worst ? ['Seguimiento posoperatorio prolongado (6 m)', 'VIP', 'Embarazo de alto riesgo', 'Convenio con aseguradora «GNP Seguros»', 'Adulto mayor'] : ['Diabetes', 'Primera vez', 'Seguimiento'])
    .map((name, i) => ({ id: uid('a', i + 1), name, color: ['BLUE', 'PINK', 'ORANGE', 'GREEN', 'GRAY'][i], patients: 0 }));
  const roster = worst ? people : [...people, ['Mateo', 'Hernández'], ['Valentina', 'Gómez'], ['Emiliano', 'Vargas'], ['Regina', 'Flores'], ['Santiago', 'Morales'], ['Camila', 'Ortega'], ['Leonardo', 'Castillo']];
  const births = ['1990-05-17', '1948-11-02', shift(today, -9), '2019-03-30', shift(today, -200), '1975-08-21', '2001-12-01'];
  // Retratos dibujados, no personas reales; en `peor` uno no carga
  const portrait = (hue) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="hsl(${hue} 45% 78%)"/><circle cx="40" cy="32" r="14" fill="hsl(${hue} 35% 45%)"/><path d="M12 80a28 28 0 0 1 56 0z" fill="hsl(${hue} 35% 45%)"/></svg>`)}`;
  const photo = (i) => (worst && i === 2 ? 'http://127.0.0.1:3191/foto-vencida' : i % 3 === 1 ? portrait((i * 67) % 360) : null);
  const patients = Array.from({ length: slug === 'vacia' ? 0 : huge ? 1240 : slug === 'una' ? 1 : worst ? people.length : 34 }, (_, i) => {
    const [firstName, lastName] = roster[i % roster.length];
    return { id: uid(7, i + 1), recordNumber: worst ? 99990 + i : i + 1, firstName, lastName, dateOfBirth: births[i % births.length], sex: ['FEMALE', 'MALE', 'OTHER'][i % 7 === 6 ? 2 : i % 2],
      phone: `55${String(12345678 + i * 1373)}`, createdAt: at(shift(today, -i * 11), '10:00'),
      photoUrl: photo(i), status: ['ACTIVE', 'ACTIVE', 'NEW', 'ACTIVE', 'INACTIVE'][i % 5],
      tags: tags.filter((_, t) => (worst ? i % 3 === 0 : (i + t) % 4 === 0)).map(({ id, name, color }) => ({ id, name, color })) };
  }).sort((a, b) => a.lastName.localeCompare(b.lastName, 'es') || a.firstName.localeCompare(b.firstName, 'es'));
  return { providers, branches, services, appts, availability, blocks, windows, tags, patients, me: {
    user: { id: uid(9, 1), email: 'recepcion@example.com', firstName: worst ? 'María Guadalupe de los Ángeles' : 'Ana', lastName: worst ? 'Fernández de Lizardi' : 'Soto', role: 'CLINIC_ADMIN', providerId: null, isDentist: false },
    tenant: { slug, name: worst ? 'Centro Médico de Especialidades Pediátricas Nuestra Señora de Guadalupe' : 'Clínica Demo', status: 'ACTIVE', plan: 'PRO', timezone: TZ } } };
}

const cache = {};
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x'); const q = url.searchParams;
  const slug = ['demo', 'peor', 'vacia', 'una', 'mil'].includes(req.headers['x-tenant-slug']) ? req.headers['x-tenant-slug'] : 'demo';
  const d = (cache[slug] ??= build(slug));
  const parts = url.pathname.split('/').filter(Boolean);
  const provider = d.providers.find((p) => p.id === parts[1]);
  const send = (body, status = 200) => { res.writeHead(body === undefined ? 404 : status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body ?? {})); };
  if (req.method !== 'GET') return send({ message: 'Banco de pruebas: solo lectura' }, 400);
  if (parts[0] === 'me') return send(d.me);
  if (parts[0] === 'branches') return send(d.branches);
  if (parts[0] === 'services') return send(d.services);
  if (parts[0] === 'specialties') return send([{ name: 'Medicina general' }]);
  if (parts[0] === 'charges') return send([]);
  if (parts[0] === 'patient-tags') return send(d.tags);
  if (parts[0] === 'patients' && !parts[1]) {
    const text = (q.get('q') ?? '').toLowerCase(), page = Number(q.get('page') ?? 1), pageSize = Number(q.get('pageSize') ?? 20);
    const found = d.patients.filter((p) => `${p.firstName} ${p.lastName} ${p.phone} ${p.recordNumber}`.toLowerCase().includes(text)
      && (!q.get('sex') || p.sex === q.get('sex')) && (!q.get('tagId') || p.tags.some((t) => t.id === q.get('tagId')))
      && local(p.createdAt) >= (q.get('registeredFrom') ?? '') && local(p.createdAt) <= (q.get('registeredTo') ?? '9999'));
    return send({ items: found.slice((page - 1) * pageSize, page * pageSize), total: found.length, page, pageSize });
  }
  if (parts[0] === 'providers' && parts[1] === 'availability') {
    const days = []; for (let day = q.get('from'); day <= q.get('to'); day = shift(day, 1)) days.push(day);
    return send(d.providers.filter((p) => !q.get('providerId') || p.id === q.get('providerId'))
      .flatMap((p) => days.map((day) => d.availability(p, day, q.get('branchId'), p.defaultDuration))));
  }
  if (parts[0] === 'providers' && parts[2] === 'availability') {
    const service = d.services.find((s) => s.id === q.get('serviceId'));
    return send(d.availability(provider, q.get('date'), q.get('branchId'), service?.durationMinutes ?? provider.defaultDuration));
  }
  if (parts[0] === 'providers' && parts[1]) {
    const i = d.providers.indexOf(provider);
    return send(provider && { ...provider, schedule: [1, 2, 3, 4, 5].flatMap((dayOfWeek) => d.windows(provider, i, '2026-12-09').map((w) => ({ dayOfWeek, ...w }))), blocks: d.blocks(i, today) });
  }
  if (parts[0] === 'providers') return send(d.providers);
  if (parts[0] === 'appointments' && parts[1] !== 'days' && parts[1]) return send(d.appts.find((a) => a.id === parts[1]));
  if (parts[0] === 'appointments') {
    const found = d.appts.filter((a) => {
      const day = local(a.startsAt);
      return day >= q.get('from') && day <= q.get('to') && (!q.get('providerId') || a.provider.id === q.get('providerId')) && (!q.get('branchId') || a.branch.id === q.get('branchId'));
    }).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    if (parts[1] !== 'days') return send(found);
    const counts = {};
    for (const a of found) if (a.status !== 'CANCELLED') counts[local(a.startsAt)] = (counts[local(a.startsAt)] ?? 0) + 1;
    return send(Object.entries(counts).map(([date, count]) => ({ date, count })));
  }
  send(undefined);
}).listen(3191, '127.0.0.1', () => console.log('API ficticia en 127.0.0.1:3191'));

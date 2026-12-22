import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';

const BASE_URL = new URL(process.argv[2] ?? 'http://127.0.0.1:8182');
assert.equal(BASE_URL.hostname, '127.0.0.1', 'Ejecuta la prueba con una base temporal local.');

function createSession() {
  const cookies = new Map();
  async function request(method, path, { body, status = 200, clinic, csrf = true } = {}) {
    if (method !== 'GET' && csrf && !cookies.has('XSRF-TOKEN')) await request('GET', '/auth/csrf');
    const headers = {};
    if (cookies.size) headers.Cookie = [...cookies].map(([key, value]) => `${key}=${value}`).join('; ');
    if (method !== 'GET' && csrf) headers['X-XSRF-TOKEN'] = decodeURIComponent(cookies.get('XSRF-TOKEN'));
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (clinic !== undefined) headers['X-LunaVet-Clinic'] = String(clinic);
    const result = await fetch(new URL('/api/v1' + path, BASE_URL), {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const cookie of result.headers.getSetCookie()) {
      const pair = cookie.split(';', 1)[0];
      const separator = pair.indexOf('=');
      const name = pair.slice(0, separator);
      const value = pair.slice(separator + 1);
      if (value) cookies.set(name, value);
      else cookies.delete(name);
    }
    assert.equal(result.status, status, `${method} ${path}: HTTP ${result.status}`);
    return result.status === 204 ? undefined : result.json().catch(() => undefined);
  }
  return request;
}

function credentials() {
  return { email: `qa-${randomUUID()}@example.test`, password: randomUUID() };
}

async function clinicAdmin(name) {
  const request = createSession();
  const account = credentials();
  await request('POST', '/auth/register-clinic', {
    body: { ...account, clinicName: `Verificación roles ${name}`, administratorName: name },
    status: 201,
  });
  const admin = await request('POST', '/auth/login', { body: account });
  return { request, account, clinicId: admin.activeClinicId, userId: admin.userId };
}

async function invite(admin, account, role, status = 201) {
  return admin.request('POST', '/local/team/invitations', {
    body: { email: account.email, role }, status, clinic: admin.clinicId,
  });
}

async function joinNewAccount(admin, name, role) {
  const account = credentials();
  const invitation = await invite(admin, account, role);
  assert.ok(Date.parse(invitation.expiresAt) - Date.now() > 47 * 60 * 60 * 1000);
  const request = createSession();
  const { token } = invitation;
  await request('POST', '/auth/invitations/accept', { body: { token }, csrf: false, status: 403 });
  const preview = await request('POST', '/auth/invitations/preview', { body: { token } });
  assert.deepEqual([preview.role, preview.state], [role, 'NEW_ACCOUNT']);
  const accepted = await request('POST', '/auth/invitations/accept', {
    body: { token, name, password: account.password },
  });
  assert.equal(accepted.clinicId, admin.clinicId);
  await request('POST', '/auth/invitations/accept', { body: { token }, status: 404 });
  const user = await request('POST', '/auth/login', { body: account });
  assert.equal(user.clinics[0].role, role);
  return { request, account, userId: user.userId, clinicId: accepted.clinicId };
}

const a = await clinicAdmin('Administración A');
const b = await clinicAdmin('Administración B');
const reception = await joinNewAccount(a, 'Recepción', 'RECEPTIONIST');
const vet = await joinNewAccount(a, 'Veterinario', 'VETERINARIAN');
const workspace = await a.request('GET', '/local/team', { clinic: a.clinicId });
assert.equal(workspace.members.length, 3);
assert.equal(workspace.invitations.length, 0);
await invite(reception, credentials(), 'CLINIC_ADMIN', 403);
await vet.request('GET', '/local/team', { status: 403 });
await a.request('DELETE', `/local/team/members/${a.userId}`, { status: 409 });

const recipient = credentials();
const first = await invite(a, recipient, 'RECEPTIONIST');
const replacement = await invite(a, recipient, 'VETERINARIAN');
await createSession()('POST', '/auth/invitations/preview', { body: { token: first.token }, status: 404 });
await b.request('DELETE', `/local/team/invitations/${replacement.id}`, { status: 404 });
await a.request('DELETE', `/local/team/invitations/${replacement.id}`, { status: 204 });
await createSession()('POST', '/auth/invitations/preview', { body: { token: replacement.token }, status: 404 });

const toSecondClinic = await invite(b, reception.account, 'VETERINARIAN');
const anonymous = createSession();
const existing = await anonymous('POST', '/auth/invitations/preview', { body: { token: toSecondClinic.token } });
assert.equal(existing.state, 'SIGN_IN');
await anonymous('POST', '/auth/invitations/accept', { body: { token: toSecondClinic.token }, status: 409 });
await vet.request('POST', '/auth/invitations/accept', { body: { token: toSecondClinic.token }, status: 403 });
await reception.request('POST', '/auth/invitations/accept', { body: { token: toSecondClinic.token } });

const ownerBody = { fullName: 'Propietario QA', phone: '0000000001' };
const owner = await reception.request('POST', '/owners', { body: ownerBody, clinic: a.clinicId, status: 201 });
const pet = await reception.request('POST', '/pets', { body: { ownerId: owner.id, name: 'Paciente QA' }, status: 201 });
await vet.request('POST', '/owners', { body: ownerBody, status: 403 });
await vet.request('POST', '/pets', { body: { ownerId: owner.id, name: 'Paciente' }, status: 403 });
await reception.request('DELETE', `/owners/${owner.id}`, { status: 403 });
assert.equal((await vet.request('GET', '/pets'))[0].id, pet.id);
await b.request('GET', `/owners/${owner.id}`, { status: 404 });
await b.request('PUT', `/owners/${owner.id}`, { body: ownerBody, status: 404 });
await b.request('GET', `/pets/${pet.id}`, { status: 404 });
await vet.request('PUT', '/local/clinics/active', { body: { clinicId: b.clinicId }, status: 404 });

await reception.request('PUT', '/local/clinics/active', { body: { clinicId: b.clinicId } });
await reception.request('POST', '/owners', { body: ownerBody, status: 403 });
await reception.request('GET', '/owners', { clinic: a.clinicId, status: 409 });
assert.deepEqual(await reception.request('GET', '/owners', { clinic: b.clinicId }), []);
await reception.request('PUT', '/local/clinics/active', { body: { clinicId: a.clinicId } });

const tomorrow = new Date(Date.now() + 2 * 86400000);
const date = tomorrow.toISOString().slice(0, 10);
const scheduling = {
  slotStepMinutes: 15, defaultDurationMinutes: 30,
  businessHours: [{ dayOfWeek: tomorrow.getUTCDay() || 7, opensAt: '09:00', closesAt: '13:00' }],
  services: [{ name: 'Consulta QA', durationMinutes: 30 }],
};
await reception.request('PUT', '/local/scheduling', { body: scheduling, status: 403 });
await a.request('PUT', '/local/scheduling', { body: scheduling });
const booking = { petId: pet.id, appointmentDate: date, appointmentTime: '10:00', serviceName: 'Consulta QA' };
await vet.request('POST', '/appointments/book', { body: booking, status: 403 });
const booked = await reception.request('POST', '/appointments/book', { body: booking, status: 201 });
const rescheduled = await reception.request('PATCH', `/appointments/${booked.id}/schedule`, {
  body: { appointmentDate: date, appointmentTime: '10:30' },
});
assert.match(rescheduled.appointmentTime, /^10:30/);
const statusPath = `/appointments/${booked.id}/status`;
await reception.request('PATCH', statusPath, { body: { status: 'Completada' }, status: 403 });
await vet.request('PATCH', statusPath, { body: { status: 'Cancelada' }, status: 403 });
await vet.request('PATCH', statusPath, { body: { status: 'Completada' }, status: 409 });
await vet.request('PATCH', statusPath, { body: { status: 'En consulta' } });
const done = await vet.request('PATCH', statusPath, { body: { status: 'Completada' } });
assert.equal(done.status, 'Completada');
await reception.request('PATCH', statusPath, { body: { status: 'Cancelada' }, status: 409 });
const other = await reception.request('POST', '/appointments/book', {
  body: { ...booking, appointmentTime: '11:30' }, status: 201,
});
const cancelled = await reception.request('PATCH', `/appointments/${other.id}/status`, { body: { status: 'Cancelada' } });
assert.equal(cancelled.status, 'Cancelada');
assert.deepEqual(await b.request('GET', `/appointments?from=${date}&to=${date}`), []);

const importRows = { rows: [{ ownerName: 'Otro QA', phone: '0000000002', petName: 'Otro paciente' }] };
await reception.request('POST', '/imports/patients', { body: importRows, status: 403 });
await vet.request('POST', '/imports/patients', { body: importRows, status: 403 });
await a.request('POST', '/imports/patients', { body: importRows });
await a.request('PATCH', `/local/team/members/${reception.userId}`, { body: { role: 'VETERINARIAN' }, status: 204 });
await reception.request('POST', '/owners', { body: ownerBody, status: 403 });
await a.request('DELETE', `/local/team/members/${vet.userId}`, { status: 204 });
await vet.request('GET', '/owners', { status: 403 });
const signedOutOfClinic = await vet.request('POST', '/auth/login', { body: vet.account });
assert.equal(signedOutOfClinic.activeClinicId, null);
assert.deepEqual(signedOutOfClinic.clinics, []);
const restored = await invite(a, vet.account, 'CLINIC_ADMIN');
await vet.request('POST', '/auth/invitations/accept', { body: { token: restored.token } });
assert.equal((await vet.request('GET', '/local/team')).members.length, 3);
console.log('PASS: invitaciones, roles, agenda, revocación y aislamiento entre clínicas.');

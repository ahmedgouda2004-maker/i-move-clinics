// Shared in-memory mock data store for I Move Clinics.
//
// Cloudflare Pages Functions run on the Workers runtime: module-level state lives
// only as long as the isolate does. A cold start (or a request routed to another
// isolate) gives you fresh seed data. That is expected in demo mode; the frontend
// watches the `X-Store-Boot` header to notice when it happens.
//
// All names, phone numbers and notes below are fictional placeholders.

export const DEFAULT_ADMIN_PIN = "1234";
export const SLOT_MINUTES = 30;
export const CLINIC_OPEN = "10:00";
export const CLINIC_CLOSE = "20:00";

const SEED_DOCTORS = [
  { id: "doc-1", name: "Dr. Lena Marsh", specialty: "Sports Injury", bio: "Return-to-play programs for runners and footballers.", workingDays: [0, 1, 2, 3, 4], start: "10:00", end: "16:00" },
  { id: "doc-2", name: "Dr. Omar Haddad", specialty: "Back & Spine", bio: "Manual therapy for lower back pain and posture.", workingDays: [0, 1, 2, 3, 4], start: "12:00", end: "20:00" },
  { id: "doc-3", name: "Dr. Priya Raman", specialty: "Post-Surgery Rehab", bio: "Knee, hip and shoulder rehab after surgery.", workingDays: [1, 2, 3, 4, 6], start: "10:00", end: "18:00" },
  { id: "doc-4", name: "Dr. Tom Okafor", specialty: "Neck & Shoulder", bio: "Desk-worker neck pain and frozen shoulder.", workingDays: [0, 2, 4, 6], start: "14:00", end: "20:00" },
  { id: "doc-5", name: "Dr. Sara Lindqvist", specialty: "Women's Health Physio", bio: "Pre- and post-natal care and pelvic floor.", workingDays: [0, 1, 3, 6], start: "10:00", end: "15:00" },
  { id: "doc-6", name: "Dr. Karim Nasser", specialty: "Neuro Rehab", bio: "Balance, gait and stroke recovery.", workingDays: [1, 2, 3, 4, 6], start: "11:00", end: "19:00" },
  { id: "doc-7", name: "Dr. Gebril", specialty: "Sports Injury", bio: "Trial doctor profile for testing the demo.", workingDays: [0, 1, 2, 3, 4, 6], start: "10:00", end: "20:00" },
];

function isoDate(d) {
  return d.toISOString().slice(0, 10);
}

// Next date (from today, inclusive, + offset days) on which the doctor works.
function nextWorkingDate(doctor, offset) {
  const d = new Date();
  d.setUTCHours(12, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + offset);
  for (let i = 0; i < 14; i++) {
    if (doctor.workingDays.includes(d.getUTCDay())) return isoDate(d);
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return isoDate(d);
}

function buildSeed() {
  const doctors = SEED_DOCTORS.map((d) => ({ ...d, workingDays: [...d.workingDays] }));
  const byId = Object.fromEntries(doctors.map((d) => [d.id, d]));
  const now = new Date().toISOString();
  const bookings = [
    { id: "IMC-1001", doctorId: "doc-1", date: nextWorkingDate(byId["doc-1"], 1), time: "10:30", patientName: "Alex Demo", phone: "+20 100 000 0001", notes: "Ankle sprain from football", createdAt: now },
    { id: "IMC-1002", doctorId: "doc-2", date: nextWorkingDate(byId["doc-2"], 1), time: "13:00", patientName: "Jordan Sample", phone: "+20 100 000 0002", notes: "", createdAt: now },
    { id: "IMC-1003", doctorId: "doc-3", date: nextWorkingDate(byId["doc-3"], 2), time: "11:00", patientName: "Sam Placeholder", phone: "+20 100 000 0003", notes: "6 weeks after ACL repair", createdAt: now },
    { id: "IMC-1004", doctorId: "doc-1", date: nextWorkingDate(byId["doc-1"], 1), time: "14:00", patientName: "Riley Test", phone: "+20 100 000 0004", notes: "", createdAt: now },
    { id: "IMC-1005", doctorId: "doc-4", date: nextWorkingDate(byId["doc-4"], 3), time: "17:30", patientName: "Casey Example", phone: "+20 100 000 0005", notes: "Stiff neck, desk job", createdAt: now },
    { id: "IMC-1006", doctorId: "doc-7", date: nextWorkingDate(byId["doc-7"], 1), time: "12:00", patientName: "Gebril Test Patient", phone: "+20 100 000 0006", notes: "Trial booking with Dr. Gebril", createdAt: now },
  ];
  return { doctors, bookings, nextBookingNum: 1007, nextDoctorNum: 8 };
}

// ---- state ---------------------------------------------------------------

// Initialised lazily on the first request: the Workers runtime forbids random
// values at module (global) scope, and the clock reads as 0 there, which would
// put the seed bookings in 1970.
let state = null;
let bootId = null;

function ensureState() {
  if (!state) {
    state = buildSeed();
    bootId = crypto.randomUUID();
  }
}

export function getState() {
  ensureState();
  return state;
}

export function resetState() {
  state = buildSeed();
  bootId = crypto.randomUUID();
  return state;
}

export function newBookingId() {
  return `IMC-${state.nextBookingNum++}`;
}

export function newDoctorId() {
  return `doc-${state.nextDoctorNum++}`;
}

// ---- HTTP helpers --------------------------------------------------------

export function json(data, status = 200, extraHeaders = {}) {
  ensureState();
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Store-Boot": bootId,
      "Access-Control-Expose-Headers": "X-Store-Boot",
      ...extraHeaders,
    },
  });
}

export function error(message, status = 400, details) {
  return json({ error: message, ...(details ? { details } : {}) }, status);
}

export async function readJson(request) {
  try {
    const body = await request.json();
    return body && typeof body === "object" && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

// Admin actions send the PIN in the X-Admin-Pin header. An ADMIN_PIN
// environment variable overrides the default, but none is required.
export function isAdmin(request, env) {
  const pin = (env && env.ADMIN_PIN) || DEFAULT_ADMIN_PIN;
  return request.headers.get("X-Admin-Pin") === String(pin);
}

export function requireAdmin(request, env) {
  return isAdmin(request, env) ? null : error("Admin PIN required or incorrect.", 401);
}

// ---- validation ----------------------------------------------------------

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function toMinutes(t) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export function isValidTime(t) {
  return typeof t === "string" && TIME_RE.test(t);
}

export function isValidDate(s) {
  if (typeof s !== "string" || !DATE_RE.test(s)) return false;
  const d = new Date(`${s}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && isoDate(d) === s;
}

export function dayOfWeek(dateStr) {
  return new Date(`${dateStr}T12:00:00Z`).getUTCDay();
}

function clean(v, max) {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

// Validates doctor input. With `partial`, only fields present are checked.
// Returns { value } or { error }.
export function validateDoctor(body, partial = false) {
  const out = {};
  const has = (k) => body[k] !== undefined;

  if (!partial || has("name")) {
    out.name = clean(body.name, 80);
    if (out.name.length < 2) return { error: "Doctor name is required." };
  }
  if (!partial || has("specialty")) {
    out.specialty = clean(body.specialty, 60);
    if (!out.specialty) return { error: "Specialty is required." };
  }
  if (has("bio")) out.bio = clean(body.bio, 200);
  else if (!partial) out.bio = "";

  if (!partial || has("start") || has("end")) {
    const start = has("start") ? body.start : partial ? undefined : CLINIC_OPEN;
    const end = has("end") ? body.end : partial ? undefined : CLINIC_CLOSE;
    if (start !== undefined) {
      if (!isValidTime(start)) return { error: "Start time must be HH:MM." };
      out.start = start;
    }
    if (end !== undefined) {
      if (!isValidTime(end)) return { error: "End time must be HH:MM." };
      out.end = end;
    }
  }
  if (!partial || has("workingDays")) {
    const days = has("workingDays") ? body.workingDays : [0, 1, 2, 3, 4];
    if (!Array.isArray(days) || days.length === 0 || !days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) {
      return { error: "Working days must be a non-empty list of weekday numbers (0 = Sunday … 6 = Saturday)." };
    }
    out.workingDays = [...new Set(days)].sort((a, b) => a - b);
  }
  return { value: out };
}

export function checkHours(doctor) {
  const s = toMinutes(doctor.start);
  const e = toMinutes(doctor.end);
  if (s < toMinutes(CLINIC_OPEN) || e > toMinutes(CLINIC_CLOSE)) {
    return `Working hours must fall within clinic hours (${CLINIC_OPEN}–${CLINIC_CLOSE}).`;
  }
  if (e - s < SLOT_MINUTES) return "End time must be at least 30 minutes after start time.";
  return null;
}

// Public view of a booking: enough for the patient UI to grey out slots,
// without exposing other patients' names or phone numbers.
export function publicBooking(b) {
  return { doctorId: b.doctorId, date: b.date, time: b.time };
}

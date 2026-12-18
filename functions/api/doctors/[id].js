import { getState, json, error, readJson, requireAdmin, validateDoctor, checkHours } from "../_store.js";

// PUT /api/doctors/:id — edit doctor details (admin). Accepts any subset of fields.
export async function onRequestPut({ request, env, params }) {
  const denied = requireAdmin(request, env);
  if (denied) return denied;

  const state = getState();
  const doctor = state.doctors.find((d) => d.id === params.id);
  if (!doctor) return error("Doctor not found. Demo data may have been reset.", 404);

  const body = await readJson(request);
  if (!body) return error("Request body must be a JSON object.");

  const { value, error: msg } = validateDoctor(body, true);
  if (msg) return error(msg);
  const merged = { ...doctor, ...value, id: doctor.id };
  const hoursMsg = checkHours(merged);
  if (hoursMsg) return error(hoursMsg);

  Object.assign(doctor, merged);
  return json({ doctor });
}

// DELETE /api/doctors/:id — remove a doctor (admin). Their bookings are cancelled too.
export async function onRequestDelete({ request, env, params }) {
  const denied = requireAdmin(request, env);
  if (denied) return denied;

  const state = getState();
  const idx = state.doctors.findIndex((d) => d.id === params.id);
  if (idx === -1) return error("Doctor not found. Demo data may have been reset.", 404);

  const [removed] = state.doctors.splice(idx, 1);
  const before = state.bookings.length;
  state.bookings = state.bookings.filter((b) => b.doctorId !== removed.id);
  return json({ deleted: removed, cancelledBookings: before - state.bookings.length });
}

import { getState, json, error, readJson, requireAdmin, validateDoctor, checkHours, newDoctorId } from "./_store.js";

// GET /api/doctors — list all doctors
export async function onRequestGet() {
  return json({ doctors: getState().doctors });
}

// POST /api/doctors — add a doctor (admin)
export async function onRequestPost({ request, env }) {
  const denied = requireAdmin(request, env);
  if (denied) return denied;

  const body = await readJson(request);
  if (!body) return error("Request body must be a JSON object.");

  const { value, error: msg } = validateDoctor(body);
  if (msg) return error(msg);
  const hoursMsg = checkHours(value);
  if (hoursMsg) return error(hoursMsg);

  const doctor = { id: newDoctorId(), ...value };
  getState().doctors.push(doctor);
  return json({ doctor }, 201);
}

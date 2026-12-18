import { resetState, json, requireAdmin } from "./_store.js";

// POST /api/reset — restore the original placeholder seed data (admin).
export async function onRequestPost({ request, env }) {
  const denied = requireAdmin(request, env);
  if (denied) return denied;

  const state = resetState();
  return json({ ok: true, doctors: state.doctors.length, bookings: state.bookings.length });
}

import { getState, json, error, requireAdmin } from "../_store.js";

// DELETE /api/bookings/:id — cancel a booking (admin). Frees the slot.
export async function onRequestDelete({ request, env, params }) {
  const denied = requireAdmin(request, env);
  if (denied) return denied;

  const state = getState();
  const idx = state.bookings.findIndex((b) => b.id === params.id);
  if (idx === -1) return error("Booking not found. It may already be cancelled, or demo data was reset.", 404);

  const [cancelled] = state.bookings.splice(idx, 1);
  return json({ cancelled });
}

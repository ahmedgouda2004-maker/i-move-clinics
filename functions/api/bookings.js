import {
  getState, json, error, readJson, isAdmin, publicBooking, newBookingId,
  isValidDate, isValidTime, toMinutes, dayOfWeek, SLOT_MINUTES,
} from "./_store.js";

// GET /api/bookings?date=YYYY-MM-DD&doctorId=doc-1
// Without the admin PIN, only doctorId/date/time are returned (enough to grey out
// booked slots). With the X-Admin-Pin header, full booking details are returned.
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const date = url.searchParams.get("date");
  const doctorId = url.searchParams.get("doctorId");

  let list = getState().bookings;
  if (date) list = list.filter((b) => b.date === date);
  if (doctorId) list = list.filter((b) => b.doctorId === doctorId);
  list = [...list].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

  const admin = isAdmin(request, env);
  return json({ bookings: admin ? list : list.map(publicBooking), detailed: admin });
}

// POST /api/bookings — create a booking. Same doctor + date + time returns 409.
export async function onRequestPost({ request }) {
  const body = await readJson(request);
  if (!body) return error("Request body must be a JSON object.");

  const state = getState();
  const doctorId = typeof body.doctorId === "string" ? body.doctorId : "";
  const date = body.date;
  const time = body.time;
  const patientName = typeof body.patientName === "string" ? body.patientName.trim().slice(0, 80) : "";
  const phone = typeof body.phone === "string" ? body.phone.trim().slice(0, 30) : "";
  const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 500) : "";

  const doctor = state.doctors.find((d) => d.id === doctorId);
  if (!doctor) return error("Doctor not found. Demo data may have been reset — please pick a doctor again.", 404, { code: "DOCTOR_NOT_FOUND" });
  if (!isValidDate(date)) return error("Date must be YYYY-MM-DD.");
  if (!isValidTime(time)) return error("Time must be HH:MM.");
  if (patientName.length < 2) return error("Patient name is required.");
  if (phone.replace(/\D/g, "").length < 7) return error("A valid phone number is required.");

  // Reject dates clearly in the past (one day of slack for time zones).
  const yesterday = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  if (date < yesterday) return error("That date is in the past.");

  if (!doctor.workingDays.includes(dayOfWeek(date))) return error(`${doctor.name} does not work on that day.`);
  const t = toMinutes(time);
  if (t < toMinutes(doctor.start) || t + SLOT_MINUTES > toMinutes(doctor.end) || t % SLOT_MINUTES !== 0) {
    return error(`That time is outside ${doctor.name}'s hours (${doctor.start}–${doctor.end}).`);
  }

  // Double-booking prevention. The check and the insert run in the same
  // synchronous block, so no other request can interleave between them.
  const clash = state.bookings.find((b) => b.doctorId === doctorId && b.date === date && b.time === time);
  if (clash) return error("This slot has just been booked. Please choose another time.", 409, { code: "SLOT_TAKEN" });

  const booking = { id: newBookingId(), doctorId, date, time, patientName, phone, notes, createdAt: new Date().toISOString() };
  state.bookings.push(booking);
  return json({ booking: { ...booking, doctorName: doctor.name, specialty: doctor.specialty } }, 201);
}

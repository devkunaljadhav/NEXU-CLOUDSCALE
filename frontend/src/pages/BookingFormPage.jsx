import { useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { CheckCircle2, X } from "lucide-react";
import { getEvent } from "../api/events";
import { createBooking } from "../api/bookings";
import { formatCurrency } from "../components/EventCard";
import { Loading, ErrorState } from "../components/States";
import Toast from "../components/Toast";

export default function BookingFormPage() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const [event, setEvent] = useState(null);
  const [selected, setSelected] = useState([]);
  const [customer, setCustomer] = useState({ name: "", email: "", phone: "" });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const response = await getEvent(eventId);
        setEvent(response.data.data);
        const seats = JSON.parse(sessionStorage.getItem(`nexu-seats-${eventId}`) || "[]");
        setSelected(seats);
      } catch (err) { setError(err.userMessage); }
      finally { setLoading(false); }
    };
    load();
  }, [eventId]);

  const validate = () => {
    const next = {};
    if (customer.name.trim().length < 2) next.name = "Enter your full name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) next.email = "Enter a valid email address.";
    if (!/^[6-9]\d{9}$/.test(customer.phone)) next.phone = "Enter a valid 10-digit Indian mobile number.";
    if (!selected.length) next.seats = "Please select at least one seat.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const openConfirmation = (e) => {
    e.preventDefault();
    if (validate()) setConfirmOpen(true);
  };

  const submit = async () => {
    setSubmitting(true); setToast("");
    try {
      const response = await createBooking({ eventId, customer, seats: selected });
      sessionStorage.removeItem(`nexu-seats-${eventId}`);
      navigate(`/booking/confirmation/${response.data.data.id}`);
    } catch (err) { setToast(err.userMessage); setConfirmOpen(false); }
    finally { setSubmitting(false); }
  };

  if (loading) return <Loading text="Preparing booking..." />;
  if (error) return <ErrorState message={error} />;
  if (!event) return null;

  return (
    <section className="section booking-page">
      <Toast message={toast} onClose={() => setToast("")} />
      <div className="container">
        <Link className="back-link" to={`/events/${eventId}/seats`}>← Change seats</Link>
        <div className="booking-layout">
          <form className="booking-form-card" onSubmit={openConfirmation}>
            <span className="eyebrow dark">Your details</span><h1>Complete your booking</h1>
            <div className="form-grid">
              <label>Full name<input value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} placeholder="Enter full name" /><small className="form-error">{errors.name}</small></label>
              <label>Email address<input type="email" value={customer.email} onChange={(e) => setCustomer({ ...customer, email: e.target.value })} placeholder="name@example.com" /><small className="form-error">{errors.email}</small></label>
              <label className="full-field">Mobile number<div className="phone-field"><span>+91</span><input inputMode="numeric" value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })} placeholder="98765 43210" /></div><small className="form-error">{errors.phone}</small></label>
            </div>
            {errors.seats && <p className="form-error">{errors.seats}</p>}
            <button className="button button-primary full-width" type="submit">Review & Confirm</button>
          </form>
          <aside className="booking-summary-card">
            <h2>Booking summary</h2>
            <div className="summary-event"><strong>{event.name}</strong><span>{event.date} · {event.time}</span><span>{event.venue}, {event.city}</span></div>
            <div className="summary-line"><span>Seats</span><strong>{selected.join(", ") || "Not selected"}</strong></div>
            <div className="summary-line"><span>Tickets</span><strong>{selected.length}</strong></div>
            <div className="summary-total"><span>Total amount</span><strong>{formatCurrency(selected.length * event.ticketPrice)}</strong></div>
          </aside>
        </div>
      </div>
      {confirmOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal">
            <button className="modal-close" onClick={() => setConfirmOpen(false)} aria-label="Close"><X size={19} /></button>
            <span className="modal-icon"><CheckCircle2 /></span><h2>Confirm your booking?</h2>
            <p>{selected.length} ticket(s) for {event.name}. Total {formatCurrency(selected.length * event.ticketPrice)}.</p>
            <div className="modal-actions"><button className="button button-outline" onClick={() => setConfirmOpen(false)}>Go back</button><button className="button button-primary" disabled={submitting} onClick={submit}>{submitting ? "Booking..." : "Confirm Booking"}</button></div>
          </div>
        </div>
      )}
    </section>
  );
}

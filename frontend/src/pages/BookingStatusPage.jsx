import { useState } from "react";
import { Search } from "lucide-react";
import { getBooking } from "../api/bookings";
import { getEvent } from "../api/events";
import { formatCurrency } from "../components/EventCard";
import { Loading } from "../components/States";

export default function BookingStatusPage() {
  const [bookingId, setBookingId] = useState("");
  const [booking, setBooking] = useState(null);
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const lookup = async (e) => {
    e.preventDefault();
    setMessage(""); setBooking(null); setEvent(null);
    if (!bookingId.trim()) { setMessage("Enter a booking ID."); return; }
    setLoading(true);
    try {
      const response = await getBooking(bookingId.trim());
      setBooking(response.data.data);
      const eventResponse = await getEvent(response.data.data.eventId);
      setEvent(eventResponse.data.data);
    } catch (err) { setMessage(err.userMessage || "No booking found with that ID."); }
    finally { setLoading(false); }
  };

  return (
    <section className="section status-page">
      <div className="container narrow">
        <div className="page-heading centered"><span className="eyebrow dark">Booking lookup</span><h1>Check your booking status</h1><p>Enter the booking ID shown on your confirmation.</p></div>
        <form className="lookup-form" onSubmit={lookup}><label><Search size={19} /><input value={bookingId} onChange={(e) => setBookingId(e.target.value)} placeholder="e.g. NXU-2026-000001" /></label><button className="button button-primary">Check Status</button></form>
        {loading && <Loading text="Looking up booking..." />}
        {message && <div className="lookup-message">{message}</div>}
        {booking && event && (
          <div className="lookup-result">
            <div className="ticket-card-header"><div><span>Booking ID</span><strong>{booking.id}</strong></div><span className={`status-badge ${booking.status.toLowerCase()}`}>{booking.status}</span></div>
            <dl><div><dt>Event</dt><dd>{event.name}</dd></div><div><dt>Customer</dt><dd>{booking.customer.name}</dd></div><div><dt>Email</dt><dd>{booking.customer.email}</dd></div><div><dt>Seats</dt><dd>{booking.seats.join(", ")}</dd></div><div><dt>Amount</dt><dd>{formatCurrency(booking.totalAmount)}</dd></div><div><dt>Booking date</dt><dd>{new Date(booking.createdAt).toLocaleDateString("en-IN")}</dd></div></dl>
          </div>
        )}
      </div>
    </section>
  );
}

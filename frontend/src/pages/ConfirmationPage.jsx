import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CheckCircle2, Download, Printer } from "lucide-react";
import { getBooking } from "../api/bookings";
import { getEvent } from "../api/events";
import { formatCurrency, formatDate } from "../components/EventCard";
import { Loading, ErrorState } from "../components/States";

export default function ConfirmationPage() {
  const { bookingId } = useParams();
  const [booking, setBooking] = useState(null);
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const bookingResponse = await getBooking(bookingId);
        setBooking(bookingResponse.data.data);
        const eventResponse = await getEvent(bookingResponse.data.data.eventId);
        setEvent(eventResponse.data.data);
      } catch (err) { setError(err.userMessage); }
      finally { setLoading(false); }
    };
    load();
  }, [bookingId]);

  if (loading) return <Loading text="Loading confirmation..." />;
  if (error) return <ErrorState message={error} />;

  const downloadSummary = () => {
    const text = `NEXU CloudScale Booking\nBooking ID: ${booking.id}\nEvent: ${event.name}\nCustomer: ${booking.customer.name}\nSeats: ${booking.seats.join(", ")}\nAmount: ${formatCurrency(booking.totalAmount)}\nStatus: ${booking.status}`;
    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = `${booking.id}-booking.txt`; anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="section confirmation-page">
      <div className="container narrow">
        <div className="confirmation-success"><span><CheckCircle2 /></span><h1>Booking successful!</h1><p>Your seats are reserved. Booking status: {booking.status}.</p></div>
        <div className="ticket-card">
          <div className="ticket-card-header"><div><span>Booking ID</span><strong>{booking.id}</strong></div><span className="status-badge confirmed">{booking.status}</span></div>
          <div className="ticket-details">
            <div><h2>{event.name}</h2><p>{formatDate(event.date)} · {event.time}</p><p>{event.venue}, {event.city}</p></div>
            <dl><div><dt>Customer</dt><dd>{booking.customer.name}</dd></div><div><dt>Email</dt><dd>{booking.customer.email}</dd></div><div><dt>Seats</dt><dd>{booking.seats.join(", ")}</dd></div><div><dt>Amount</dt><dd>{formatCurrency(booking.totalAmount)}</dd></div><div><dt>Booked on</dt><dd>{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(booking.createdAt))}</dd></div></dl>
          </div>
          <div className="ticket-actions"><button className="button button-outline" onClick={() => window.print()}><Printer size={17} /> Print</button><button className="button button-primary" onClick={downloadSummary}><Download size={17} /> Download</button></div>
        </div>
        <Link className="button button-outline full-width confirmation-home" to="/">Back to Home</Link>
      </div>
    </section>
  );
}

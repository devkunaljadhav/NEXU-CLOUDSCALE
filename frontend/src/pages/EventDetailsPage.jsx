import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CalendarDays, MapPin, Ticket, Users } from "lucide-react";
import { getEvent } from "../api/events";
import { formatCurrency, formatDate } from "../components/EventCard";
import { Loading, ErrorState } from "../components/States";

export default function EventDetailsPage() {
  const { id } = useParams();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true); setError("");
    try { const response = await getEvent(id); setEvent(response.data.data); }
    catch (err) { setError(err.userMessage); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [id]);

  if (loading) return <Loading text="Loading event details..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!event) return null;

  return (
    <section className="details-page">
      <div className="container">
        <Link className="back-link" to="/events">← Back to events</Link>
        <div className="details-banner"><img src={event.imageUrl} alt={event.name} onError={(e) => { e.currentTarget.src = "https://images.unsplash.com/photo-1492684223066-81342ee5ff30"; }} /><span className="category-chip">{event.category}</span></div>
        <div className="details-layout">
          <article>
            <h1>{event.name}</h1>
            <p className="details-description">{event.description}</p>
            <div className="info-grid">
              <div><CalendarDays /><span><small>Date & time</small><strong>{formatDate(event.date)} · {event.time}</strong></span></div>
              <div><MapPin /><span><small>Venue</small><strong>{event.venue}, {event.city}</strong></span></div>
              <div><Ticket /><span><small>Ticket price</small><strong>{formatCurrency(event.ticketPrice)}</strong></span></div>
              <div><Users /><span><small>Availability</small><strong>{event.availableSeats} of {event.totalSeats} seats</strong></span></div>
            </div>
            <div className="event-info"><h2>Event information</h2><p>Doors open 60 minutes before the scheduled start. Please carry a valid photo ID. This is a ticketed event and seat numbers are assigned during booking.</p></div>
          </article>
          <aside className="booking-card">
            <span>From</span><strong>{formatCurrency(event.ticketPrice)}</strong><small>per ticket</small>
            <div className="availability"><span className="status-dot"></span>{event.availableSeats} seats available</div>
            <Link className="button button-primary full-width" to={`/events/${event.id}/seats`}>Book Tickets</Link>
          </aside>
        </div>
      </div>
    </section>
  );
}

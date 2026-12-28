import { Link } from "react-router-dom";
import { CalendarDays, MapPin, Ticket } from "lucide-react";

export function formatDate(date) {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${date}T12:00:00`));
}

export function formatCurrency(amount) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);
}

export default function EventCard({ event }) {
  return (
    <article className="event-card">
      <Link className="event-image-wrap" to={`/events/${event.id}`}>
        <img className="event-image" src={event.imageUrl} alt={event.name} onError={(e) => { e.currentTarget.src = "https://images.unsplash.com/photo-1492684223066-81342ee5ff30"; }} />
        <span className="category-chip">{event.category}</span>
      </Link>
      <div className="event-card-body">
        <h3><Link to={`/events/${event.id}`}>{event.name}</Link></h3>
        <div className="event-meta"><CalendarDays size={16} /><span>{formatDate(event.date)} · {event.time}</span></div>
        <div className="event-meta"><MapPin size={16} /><span>{event.venue}, {event.city}</span></div>
        <div className="event-card-footer">
          <div><span className="price">{formatCurrency(event.ticketPrice)}</span><span className="per-person"> / person</span></div>
          <div className="seat-count"><Ticket size={15} /> {event.availableSeats ?? event.totalSeats - (event.bookedSeats?.length || 0)} seats</div>
        </div>
        <Link className="button button-outline full-width" to={`/events/${event.id}`}>View Details</Link>
      </div>
    </article>
  );
}

import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Armchair, ArrowRight } from "lucide-react";
import { getEvent } from "../api/events";
import { formatCurrency } from "../components/EventCard";
import { Loading, ErrorState } from "../components/States";

export default function SeatSelectionPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [event, setEvent] = useState(null);
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = async () => {
    setLoading(true); setError("");
    try { const response = await getEvent(id); setEvent(response.data.data); }
    catch (err) { setError(err.userMessage); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [id]);

  if (loading) return <Loading text="Loading seat map..." />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const toggleSeat = (seat) => {
    setNotice("");
    if (event.bookedSeats.includes(seat)) return;
    if (selected.includes(seat)) setSelected(selected.filter((item) => item !== seat));
    else if (selected.length >= 10) setNotice("You can book a maximum of 10 seats.");
    else setSelected([...selected, seat].sort((left, right) => left.localeCompare(right, "en", { numeric: true })));
  };

  const continueBooking = () => {
    if (!selected.length) { setNotice("Please select at least one seat."); return; }
    sessionStorage.setItem(`nexu-seats-${id}`, JSON.stringify(selected));
    navigate(`/booking/${id}`);
  };

  const rows = Array.from({ length: event.rows }, (_, index) => String.fromCharCode(65 + index));
  return (
    <section className="section seat-page">
      <div className="container">
        <Link className="back-link" to={`/events/${id}`}>← Back to event</Link>
        <div className="seat-layout">
          <div className="seat-map-card">
            <div className="seat-map-header"><div><span className="eyebrow dark">Seat selection</span><h1>{event.name}</h1></div><span>{event.availableSeats} seats available</span></div>
            <div className="screen">STAGE / SCREEN</div>
            <div className="seat-scroll">
              <div className="seat-grid">
                {rows.map((row) => (
                  <div className="seat-row" key={row}>
                    <span className="row-label">{row}</span>
                    {Array.from({ length: event.seatsPerRow }, (_, index) => {
                      const seat = `${row}${index + 1}`;
                      const booked = event.bookedSeats.includes(seat);
                      const isSelected = selected.includes(seat);
                      return (
                        <button key={seat} className={`seat ${booked ? "booked" : ""} ${isSelected ? "selected" : ""}`} disabled={booked} onClick={() => toggleSeat(seat)} aria-label={`${seat}${booked ? " unavailable" : ""}`}>
                          <Armchair size={16} /><span>{index + 1}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
            <div className="seat-legend">
              <span><i className="legend-seat available"></i> Available</span>
              <span><i className="legend-seat selected"></i> Selected</span>
              <span><i className="legend-seat booked"></i> Booked</span>
            </div>
          </div>
          <aside className="seat-summary">
            <h2>Booking summary</h2>
            <div className="summary-event"><strong>{event.name}</strong><span>{event.date} · {event.time}</span><span>{event.venue}, {event.city}</span></div>
            <div className="summary-line"><span>Selected seats</span><strong>{selected.length ? selected.join(", ") : "None"}</strong></div>
            <div className="summary-line"><span>Tickets</span><strong>{selected.length}</strong></div>
            <div className="summary-total"><span>Total</span><strong>{formatCurrency(selected.length * event.ticketPrice)}</strong></div>
            {notice && <p className="form-error">{notice}</p>}
            <button className="button button-primary full-width" onClick={continueBooking}>Continue <ArrowRight size={17} /></button>
          </aside>
        </div>
      </div>
    </section>
  );
}

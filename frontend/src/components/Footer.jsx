import { Link } from "react-router-dom";
import { Ticket } from "lucide-react";

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-grid">
        <div>
          <div className="brand footer-brand"><span className="brand-mark"><Ticket size={20} /></span><span>NEXU <b>CloudScale</b></span></div>
          <p>Discover remarkable events and book your next experience with confidence.</p>
        </div>
        <div><h4>Explore</h4><Link to="/events">All Events</Link><Link to="/booking-status">Booking Status</Link></div>
        <div><h4>Support</h4><a href="mailto:support@nexu.example">Contact Support</a><span>Mon-Sat, 9:00-18:00</span></div>
      </div>
      <div className="container footer-bottom"><span>© 2026 NEXU CloudScale</span><span>Built for remarkable experiences</span></div>
    </footer>
  );
}

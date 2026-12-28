import { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { CalendarDays, Menu, Search, Ticket, X } from "lucide-react";

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const navClass = ({ isActive }) => `nav-link ${isActive ? "active" : ""}`;
  return (
    <header className="navbar">
      <div className="container nav-inner">
        <Link className="brand" to="/" aria-label="NEXU CloudScale home">
          <span className="brand-mark"><Ticket size={20} /></span>
          <span>NEXU <b>CloudScale</b></span>
        </Link>
        <nav className={open ? "nav-links open" : "nav-links"} aria-label="Main navigation">
          <NavLink className={navClass} to="/" end onClick={() => setOpen(false)}>Home</NavLink>
          <NavLink className={navClass} to="/events" onClick={() => setOpen(false)}>Events</NavLink>
          <NavLink className={navClass} to="/booking-status" onClick={() => setOpen(false)}>Booking Status</NavLink>
        </nav>
        <div className="nav-actions">
          <Link className="icon-button" to="/events" aria-label="Search events"><Search size={18} /></Link>
          <Link className="button button-primary nav-book" to="/events"><CalendarDays size={17} /> Explore</Link>
          <button className="icon-button menu-button" onClick={() => setOpen(!open)} aria-label="Toggle menu">
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
    </header>
  );
}

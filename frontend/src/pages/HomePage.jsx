import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, BadgeCheck, CalendarCheck, Search, ShieldCheck, Sparkles, Users } from "lucide-react";
import { getEvents } from "../api/events";
import EventCard from "../components/EventCard";
import { Loading, ErrorState } from "../components/States";

const categories = [
  { name: "Music", icon: "♪" }, { name: "Technology", icon: "⌘" }, { name: "Sports", icon: "◆" },
  { name: "Business", icon: "◫" }, { name: "Comedy", icon: "☺" }, { name: "Workshop", icon: "⚙" }
];

export default function HomePage() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const navigate = useNavigate();

  const load = async () => {
    setLoading(true); setError("");
    try { const response = await getEvents(); setEvents(response.data.data); }
    catch (err) { setError(err.userMessage); }
    finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const submitSearch = (event) => {
    event.preventDefault();
    navigate(`/events${search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ""}`);
  };

  return (
    <>
      <section className="hero">
        <div className="container hero-inner">
          <div className="hero-copy">
            <span className="eyebrow"><Sparkles size={15} /> Your next experience starts here</span>
            <h1>Discover Events.<br /><span>Book Your Experience.</span></h1>
            <p>From stadium nights to intimate workshops, find and reserve remarkable events across India.</p>
            <form className="hero-search" onSubmit={submitSearch}>
              <Search size={20} />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search events, artists, or venues" aria-label="Search events" />
              <button className="button button-primary" type="submit">Search</button>
            </form>
            <Link className="hero-explore" to="/events">Explore Events <ArrowRight size={17} /></Link>
          </div>
          <div className="hero-visual" aria-hidden="true">
            <div className="orb orb-one"></div><div className="orb orb-two"></div>
            <div className="hero-ticket">
              <span>FEATURED EXPERIENCE</span>
              <h3>{events[0]?.name || "Live in Mumbai"}</h3>
              <div className="ticket-divider"></div>
              <p>{events[0] ? `${events[0].city} · ${events[0].time}` : "Mumbai · 19:30"}</p>
              <div className="ticket-seats"><Users size={18} /> Limited seats available</div>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-heading"><div><span className="eyebrow dark">Featured</span><h2>Trending events</h2></div><Link className="text-link" to="/events">View all <ArrowRight size={16} /></Link></div>
          {loading ? <Loading text="Finding featured events..." /> : error ? <ErrorState message={error} onRetry={load} /> : (
            <div className="event-grid">{events.slice(0, 6).map((event) => <EventCard event={event} key={event.id} />)}</div>
          )}
        </div>
      </section>

      <section className="section category-section">
        <div className="container">
          <div className="section-heading centered"><div><span className="eyebrow dark">Browse</span><h2>Popular categories</h2></div></div>
          <div className="category-grid">{categories.map((category) => (
            <Link className="category-card" key={category.name} to={`/events?category=${encodeURIComponent(category.name)}`}><span>{category.icon}</span><strong>{category.name}</strong><ArrowRight size={16} /></Link>
          ))}</div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-heading centered"><div><span className="eyebrow dark">Simple booking</span><h2>How it works</h2></div></div>
          <div className="steps">
            <div className="step"><span>01</span><Search size={26} /><h3>Discover</h3><p>Browse curated events by category, city, date, or price.</p></div>
            <div className="step"><span>02</span><CalendarCheck size={26} /><h3>Select seats</h3><p>Choose the seats you want from a clear live seat map.</p></div>
            <div className="step"><span>03</span><BadgeCheck size={26} /><h3>Book securely</h3><p>Complete your details and receive instant confirmation.</p></div>
          </div>
        </div>
      </section>

      <section className="highlights">
        <div className="container highlight-grid">
          <div><ShieldCheck /><strong>Reliable booking</strong><span>Live seat availability</span></div>
          <div><BadgeCheck /><strong>Instant confirmation</strong><span>Unique booking reference</span></div>
          <div><Users /><strong>Curated experiences</strong><span>Across major Indian cities</span></div>
        </div>
      </section>
    </>
  );
}

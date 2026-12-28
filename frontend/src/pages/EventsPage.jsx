import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import { getEvents } from "../api/events";
import EventCard from "../components/EventCard";
import { Loading, EmptyState, ErrorState } from "../components/States";

export default function EventsPage() {
  const [params, setParams] = useSearchParams();
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(6);
  const search = params.get("search") || "";
  const category = params.get("category") || "";
  const city = params.get("city") || "";
  const sort = params.get("sort") || "";

  const load = async () => {
    setLoading(true); setError("");
    try {
      const response = await getEvents({ search: search || undefined, category: category || undefined, city: city || undefined, sort: sort || undefined });
      setEvents(response.data.data);
    } catch (err) { setError(err.userMessage); }
    finally { setLoading(false); }
  };
  useEffect(() => { setVisible(6); load(); }, [search, category, city, sort]);

  const categories = useMemo(() => ["Music", "Technology", "Sports", "Business", "Comedy", "Workshop", "Entertainment"], []);
  const cities = useMemo(() => ["Mumbai", "Pune", "Bengaluru", "Hyderabad", "Delhi"], []);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(params);
    value ? next.set(key, value) : next.delete(key);
    setParams(next);
  };

  return (
    <section className="section listing-page">
      <div className="container">
        <div className="page-heading"><span className="eyebrow dark">Discover</span><h1>Explore events</h1><p>Find your next memorable experience.</p></div>
        <div className="filters">
          <label className="search-field"><Search size={18} /><input value={search} onChange={(e) => updateParam("search", e.target.value)} placeholder="Search events" /></label>
          <select value={category} onChange={(e) => updateParam("category", e.target.value)}><option value="">All categories</option>{categories.map((item) => <option key={item}>{item}</option>)}</select>
          <select value={city} onChange={(e) => updateParam("city", e.target.value)}><option value="">All cities</option>{cities.map((item) => <option key={item}>{item}</option>)}</select>
          <select value={sort} onChange={(e) => updateParam("sort", e.target.value)}><option value="">Sort: Featured</option><option value="date">Soonest first</option><option value="price">Lowest price</option></select>
        </div>
        {loading ? <Loading text="Loading events..." /> : error ? <ErrorState message={error} onRetry={load} /> : events.length === 0 ? <EmptyState /> : (
          <>
            <p className="results-count">{events.length} event{events.length === 1 ? "" : "s"} found</p>
            <div className="event-grid">{events.slice(0, visible).map((event) => <EventCard event={event} key={event.id} />)}</div>
            {visible < events.length && <button className="button button-outline load-more" onClick={() => setVisible((value) => value + 6)}>Load more</button>}
          </>
        )}
      </div>
    </section>
  );
}

import { Link } from "react-router-dom";
import { Compass } from "lucide-react";

export default function NotFoundPage() {
  return (
    <section className="not-found"><span><Compass /></span><h1>Page not found</h1><p>The page you are looking for may have moved or no longer exists.</p><Link className="button button-primary" to="/">Return Home</Link></section>
  );
}

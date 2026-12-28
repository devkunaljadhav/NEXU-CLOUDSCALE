import { AlertCircle, LoaderCircle, SearchX } from "lucide-react";

export function Loading({ text = "Loading..." }) {
  return <div className="state-box"><LoaderCircle className="spin" size={30} /><p>{text}</p></div>;
}
export function EmptyState({ title = "No events found", text = "Try changing your search or filters." }) {
  return <div className="state-box"><SearchX size={34} /><h3>{title}</h3><p>{text}</p></div>;
}
export function ErrorState({ message, onRetry }) {
  return <div className="state-box error-state"><AlertCircle size={34} /><h3>Something went wrong</h3><p>{message}</p>{onRetry && <button className="button button-primary" onClick={onRetry}>Try Again</button>}</div>;
}

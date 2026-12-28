import { CheckCircle2, XCircle } from "lucide-react";

export default function Toast({ message, type = "error", onClose }) {
  if (!message) return null;
  return (
    <div className={`toast ${type}`} role="alert">
      {type === "success" ? <CheckCircle2 size={20} /> : <XCircle size={20} />}
      <span>{message}</span>
      <button onClick={onClose} aria-label="Dismiss notification">×</button>
    </div>
  );
}

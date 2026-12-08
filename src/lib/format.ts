// Pure formatting helpers (safe for client and server).
export const inr = (cents: number, currency = "INR") => new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(cents / 100);
export const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0);
export const humanReason = (r: string) => r.replace(/_/g, " ");
export const fmtDateTime = (iso: string, tz: string) => new Intl.DateTimeFormat("en-IN", { timeZone: tz, dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
export const ago = (iso: string) => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  return s < 60 ? "just now" : s < 3600 ? `${Math.floor(s / 60)} min ago` : s < 86400 ? `${Math.floor(s / 3600)} h ago` : `${Math.floor(s / 86400)} d ago`;
};

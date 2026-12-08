const c = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const P = {
  spark: ["M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z", "M19 16l.7 1.8 1.8.7-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z"],
  home: ["M3 11l9-8 9 8", "M5 10v10h5v-6h4v6h5V10"],
  card: ["M3 6h18v12H3z", "M3 10h18", "M7 15h3"],
  box: ["M21 8l-9-5-9 5v8l9 5 9-5V8z", "M3 8l9 5 9-5", "M12 13v8"],
  doc: ["M7 3h7l5 5v13H7z", "M14 3v5h5", "M10 13h6", "M10 17h6"],
  clock: [c(12, 12, 9), "M12 7v5l3 2"],
  shield: ["M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z", "M9 12l2 2 4-4"],
  sliders: ["M4 7h9", "M17 7h3", "M4 17h3", "M11 17h9", c(15, 7, 2), c(9, 17, 2)],
  sun: [c(12, 12, 4), "M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"],
  moon: ["M21 13.5A8.5 8.5 0 1110.5 3a7 7 0 0010.5 10.5z"],
  mic: ["M12 3a3 3 0 013 3v6a3 3 0 01-6 0V6a3 3 0 013-3z", "M5 11a7 7 0 0014 0", "M12 18v3"],
  menu: ["M4 7h16M4 12h16M4 17h16"],
  x: ["M6 6l12 12M18 6L6 18"],
  logout: ["M9 4H5v16h4", "M16 8l4 4-4 4", "M20 12H9"],
  alert: ["M12 3l10 18H2L12 3z", "M12 10v5", "M12 18h.01"],
  compare: ["M7 4v16M7 4L4 7M7 4l3 3", "M17 20V4M17 20l-3-3M17 20l3-3"],
  help: [c(12, 12, 9), "M9.5 9.5a2.5 2.5 0 115 0c0 1.7-2.5 2-2.5 4", "M12 17h.01"],
  list: ["M8 6h12M8 12h12M8 18h12", "M4 6h.01M4 12h.01M4 18h.01"],
  flag: ["M5 21V4h11l-2 4 2 4H5"],
  download: ["M12 4v11", "M7 11l5 5 5-5", "M5 20h14"],
  trash: ["M4 7h16", "M9 7V4h6v3", "M6 7l1 13h10l1-13"],
  trend: ["M3 17l6-6 4 4 8-8", "M15 7h6v6"],
  check: ["M5 12l5 5 9-10"],
} as const;
export type IconName = keyof typeof P;

export function Icon({ n, className = "h-5 w-5" }: { n: IconName; className?: string }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>{P[n].map((d, i) => <path key={i} d={d} />)}</svg>;
}

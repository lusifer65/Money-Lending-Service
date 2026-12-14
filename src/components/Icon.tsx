// Small inline stroke icon set (no icon library needed). 24×24 grid, 1.8px strokes, inherits text colour.

const PATHS = {
  home: ["M3 10.5 12 3l9 7.5", "M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"],
  users: ["M16 21v-1.5A4.5 4.5 0 0 0 11.5 15h-5A4.5 4.5 0 0 0 2 19.5V21", "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8", "M22 21v-1.5a4.5 4.5 0 0 0-3.4-4.36", "M16 3.13a4 4 0 0 1 0 7.75"],
  userCheck: ["M15 21v-1.5A4.5 4.5 0 0 0 10.5 15h-5A4.5 4.5 0 0 0 1 19.5V21", "M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8", "m16 11 2 2 4-4"],
  file: ["M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z", "M14 3v5h5", "M9 13h6", "M9 17h4"],
  checkCircle: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0", "m8 12.5 2.8 2.8L16.5 9.5"],
  chart: ["M3 3v18h18", "M7 16v-4", "M12 16V8", "M17 16v-7"],
  wallet: ["M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3", "M21 9h-5a3 3 0 0 0 0 6h5z", "M16 12h.01"],
  banknote: ["M4 6h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2", "M12 14.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5", "M6 12h.01", "M18 12h.01"],
  inbox: ["M22 12h-6l-2 3h-4l-2-3H2", "M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11"],
  message: ["M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z", "M8 9h8", "M8 13h5"],
  building: ["M3 21h18", "M5 21V8l7-5 7 5v13", "M9 21v-5h6v5", "M9 10h.01", "M15 10h.01"],
  list: ["M9 6h12", "M9 12h12", "M9 18h12", "M4 6h.01", "M4 12h.01", "M4 18h.01"],
  more: ["M5 12h.01", "M12 12h.01", "M19 12h.01"],
  grid: ["M4 4h6v6H4z", "M14 4h6v6h-6z", "M4 14h6v6H4z", "M14 14h6v6h-6z"],
  phone: ["M5 4h3.5l2 5-2.5 1.5a11 11 0 0 0 5.5 5.5L15 13.5l5 2V19a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"],
  plus: ["M12 5v14", "M5 12h14"],
  search: ["M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14", "m20 20-3.5-3.5"],
  chevronRight: ["m9 6 6 6-6 6"],
  chevronDown: ["m6 9 6 6 6-6"],
  arrowLeft: ["M19 12H5", "m12 19-7-7 7-7"],
  alert: ["M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0", "M12 9v4", "M12 17h.01"],
  info: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0", "M12 16v-4", "M12 8h.01"],
  clock: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0", "M12 7v5l3 2"],
  calendar: ["M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2", "M16 3v4", "M8 3v4", "M3 11h18"],
  shield: ["M12 3 4 6v6c0 5 3.4 8.3 8 9 4.6-.7 8-4 8-9V6z", "m9 12 2 2 4-4"],
  receipt: ["M6 3h12v18l-3-2-3 2-3-2-3 2z", "M9 8h6", "M9 12h6", "M9 16h3"],
  logout: ["M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4", "m16 17 5-5-5-5", "M21 12H9"],
  globe: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0", "M3 12h18", "M12 3a14 14 0 0 1 0 18", "M12 3a14 14 0 0 0 0 18"],
  upload: ["M12 15V3", "m7 8 5-5 5 5", "M5 21h14"],
  help: ["M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0", "M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3", "M12 17h.01"],
  mapPin: ["M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21", "M12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5"],
  x: ["M18 6 6 18", "m6 6 12 12"],
  check: ["m5 12.5 4.5 4.5L19 7.5"],
  rupee: ["M6 4h12", "M6 9h12", "M9 4a5 5 0 0 1 0 10H6l8 7"],
  printer: ["M6 9V3h12v6", "M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2", "M6 14h12v7H6z"],
  sparkle: ["M12 3v4", "M12 17v4", "M3 12h4", "M17 12h4", "m5.6 5.6 2.8 2.8", "m15.6 15.6 2.8 2.8", "m5.6 18.4 2.8-2.8", "m15.6 8.4 2.8-2.8"],
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, className = "h-5 w-5", strokeWidth = 1.8 }: { name: IconName; className?: string; strokeWidth?: number }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}>
      {PATHS[name].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

/** Round initials avatar with a stable soft colour per name. */
const AVATAR_TONES = ["bg-brand-100 text-brand-800", "bg-sky-100 text-sky-800", "bg-amber-100 text-amber-800", "bg-violet-100 text-violet-800", "bg-rose-100 text-rose-800", "bg-teal-100 text-teal-800"];
export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const parts = name.trim().split(/\s+/);
  const initials = ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const sz = { sm: "h-8 w-8 text-xs", md: "h-10 w-10 text-sm", lg: "h-12 w-12 text-base" }[size];
  return <span aria-hidden className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${sz} ${AVATAR_TONES[h % AVATAR_TONES.length]}`}>{initials}</span>;
}

const paths: Record<string, string> = {
  compass: "M12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9Z M12 2V22 M2 12H22",
  world:
    "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z M2 12h20 M12 2c6 5 6 15 0 20-6-5-6-15 0-20Z",
  pin: "M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0Z M14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z",
  heart: "M20 5c-3-3-6-1-8 1-2-2-5-4-8-1-4 4 0 9 8 15 8-6 12-11 8-15Z",
  arrow: "M3 12h17l-6-6m6 6-6 6",
  chev: "m9 5 7 7-7 7",
  back: "m15 5-7 7 7 7",
  sun: "M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2",
  plane: "m2 15 8-4 5-8 2 1-3 8 7 4-1 2-8-2-4 5-2-1 2-6-6 3Z",
  calendar: "M3 5h18v16H3z M3 10h18 M7 2v6 M17 2v6",
  users: "M15 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM4 21c0-8 15-8 15 0",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6",
  filter: "M3 7h8m5 0h5M3 17h3m5 0h10 M11 4v6 M7 14v6",
  compare: "M4 21V10h4v11z M10 21V3h4v18z M16 21v-8h4v8z",
  close: "M5 5l14 14M19 5 5 19",
  menu: "M3 6h18M3 12h18M3 18h18",
  moon: "M20 16A9 9 0 0 1 8 4 9 9 0 1 0 20 16Z",
  pause: "M8 5v14M16 5v14",
  play: "m8 4 11 8-11 8Z",
  check: "m3 12 6 6L21 6",
  layers: "m2 9 10-6 10 6-10 6z M3 14l9 5 9-5",
};
export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.55"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

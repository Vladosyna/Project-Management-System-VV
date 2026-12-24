// Line icons of the OCS design system (D-69): 24px grid, square ends, drawn in the text colour. An icon goes with a
// word; alone only for search, menu, bell and close, with a label.
const PATHS = {
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 20c0-4 3.6-6 8-6s8 2 8 6',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20h4',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  chevron: 'M9 6l6 6-6 6',
  down: 'M6 9l6 6 6-6',
  filter: 'M4 5h16l-6 8v6l-4-2v-4z',
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
  eye: 'M3 12c3-5 6-7 9-7s6 2 9 7c-3 5-6 7-9 7s-6-2-9-7zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  mail: 'M4 6h16v12H4zM4 7l8 6 8-6',
  file: 'M7 3h7l4 4v14H7zM14 3v4h4',
  chat: 'M4 5h16v11H11l-4 4v-4H4z',
  meeting: 'M5 6h14v14H5zM5 10h14M9 3v4M15 3v4',
  alert: 'M12 4l9 16H3zM12 10v4M12 17v.5',
} as const;
export type IconName = keyof typeof PATHS;

export function Icon(props: { name: IconName; size?: number; label?: string }) {
  const size = props.size ?? 16;
  return (
    <svg
      className="ocs-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={size >= 20 ? 1.5 : 2}
      strokeLinecap="square"
      role={props.label ? 'img' : undefined}
      aria-label={props.label}
      aria-hidden={props.label ? undefined : true}
    >
      <path d={PATHS[props.name]} />
    </svg>
  );
}

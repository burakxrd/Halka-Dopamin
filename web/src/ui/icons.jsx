// Tasarimdaki SF Symbol benzeri cizgi ikonlar
const Icon = ({ size = 19, stroke = 1.8, children }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={stroke}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

export const EnvelopeIcon = (p) => (
  <Icon {...p}>
    <rect x="3" y="5" width="18" height="14" rx="2.5" />
    <path d="M3.5 7l8.5 6 8.5-6" />
  </Icon>
);
export const LockIcon = (p) => (
  <Icon {...p}>
    <rect x="5" y="11" width="14" height="10" rx="2.5" />
    <path d="M8 11V7.5a4 4 0 0 1 8 0V11" />
  </Icon>
);
export const PersonIcon = (p) => (
  <Icon {...p}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0 1 16 0" />
  </Icon>
);
export const EyeIcon = (p) => (
  <Icon size={20} {...p}>
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </Icon>
);
export const EyeSlashIcon = (p) => (
  <Icon size={20} {...p}>
    <path d="M3 3l18 18M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7c1.6 0 3-.4 4.3-1" />
  </Icon>
);
export const ChevronLeftIcon = (p) => (
  <Icon size={22} stroke={2.2} {...p}>
    <path d="M15 5l-7 7 7 7" />
  </Icon>
);
export const CheckIcon = (p) => (
  <Icon size={16} stroke={2.2} {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Icon>
);

// Canim cekiyor: durtu turleri ve alternatifler
export const WavesIcon = (p) => (
  <Icon size={18} stroke={2} {...p}>
    <path d="M3 9.5c3-3 6 3 9 0s6 3 9 0M3 15c3-3 6 3 9 0s6 3 9 0" />
  </Icon>
);
export const IphoneIcon = (p) => (
  <Icon size={17} stroke={2} {...p}>
    <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
    <path d="M11 18h2" />
  </Icon>
);
export const BagIcon = (p) => (
  <Icon size={17} stroke={2} {...p}>
    <path d="M5 8h14l-1.2 13H6.2zM9 8V6.5a3 3 0 0 1 6 0V8" />
  </Icon>
);
export const PlayRectIcon = (p) => (
  <Icon size={17} stroke={2} {...p}>
    <rect x="3" y="5" width="18" height="14" rx="2.5" />
    <path d="M10 9.2l5 2.8-5 2.8z" />
  </Icon>
);
export const SmokeIcon = (p) => (
  <Icon size={17} stroke={2} {...p}>
    <path d="M3 15h14v3.5H3zM19.5 15v3.5M17.5 11c0-2 2-2 2-4.5" />
  </Icon>
);
export const EllipsisIcon = (p) => (
  <Icon size={17} stroke={2} {...p}>
    <path d="M6 12h.01M12 12h.01M18 12h.01" strokeWidth="3" />
  </Icon>
);
export const WalkIcon = (p) => (
  <Icon size={17} stroke={2.1} {...p}>
    <circle cx="13" cy="4.5" r="1.8" />
    <path d="M10 21l2-6 3 3v3M8 12l3.5-3.5 3 2.5 3 1M12 9l-1.5 6" />
  </Icon>
);
export const BookIcon = (p) => (
  <Icon size={17} stroke={2.1} {...p}>
    <path d="M3 5h6a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H3zM21 5h-6a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h7z" />
  </Icon>
);
export const DropIcon = (p) => (
  <Icon size={17} stroke={2.1} {...p}>
    <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" />
  </Icon>
);

// Odak
export const ChevronRightIcon = (p) => (
  <Icon size={16} stroke={2.2} {...p}>
    <path d="M9 5l7 7-7 7" />
  </Icon>
);
export const PauseIcon = () => (
  <Icon size={30} stroke={3.2}>
    <path d="M9 6v12M15 6v12" />
  </Icon>
);
export const PlayIcon = () => (
  <Icon size={28} stroke={1}>
    <path d="M8 5.5l11 6.5-11 6.5z" fill="currentColor" />
  </Icon>
);

export const AppleLogo = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="currentColor"
      d="M16.4 12.6c0-2.4 2-3.5 2.1-3.6-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.3 1.2 9.7.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.1-1.2 2.9-2.4.9-1.3 1.3-2.6 1.3-2.7-.1 0-2.5-1-2.4-4zM14 5.4c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.6 2.8-1.4z"
    />
  </svg>
);

// Alt sekme ikonlari
export const TargetIcon = (p) => (
  <Icon size={22} stroke={1.9} {...p}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="4" />
  </Icon>
);
export const WindIcon = (p) => (
  <Icon size={22} stroke={2} {...p}>
    <path d="M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7" />
  </Icon>
);
export const FriendsIcon = (p) => (
  <Icon size={22} stroke={1.9} {...p}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20a6.5 6.5 0 0 1 13 0M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8" />
  </Icon>
);
export const ChartIcon = (p) => (
  <Icon size={22} stroke={1.9} {...p}>
    <path d="M3 17l6-6 4 4 8-8M15 7h6v6" />
  </Icon>
);

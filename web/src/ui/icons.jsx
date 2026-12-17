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

// Alt sekme ikonlari
export const TargetIcon = (p) => (
  <Icon size={22} stroke={1.9} {...p}>
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="4" />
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

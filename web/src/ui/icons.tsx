import type { ReactNode } from 'react';

/** Icônes en SVG intégré (aucune dépendance). Toujours accompagnées d'un texte, ou nommées par leur bouton. */
export function Svg({ children, size = 24 }: { children: ReactNode; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

export const HomeIcon = () => <Svg><path d="M3 11 12 3l9 8" /><path d="M5 10v10h14V10" /></Svg>;
export const FieldsIcon = () => <Svg><path d="M3 7l9-4 9 4-9 4-9-4Z" /><path d="M3 12l9 4 9-4" /><path d="M3 17l9 4 9-4" /></Svg>;
export const ObservationsIcon = () => <Svg><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></Svg>;
export const MissionsIcon = () => <Svg><path d="M5 5l4 4M19 5l-4 4M5 19l4-4M19 19l-4-4" /><circle cx="4" cy="4" r="2" /><circle cx="20" cy="4" r="2" /><circle cx="4" cy="20" r="2" /><circle cx="20" cy="20" r="2" /><rect x="9" y="9" width="6" height="6" rx="1" /></Svg>;
export const MapIcon = () => <Svg><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z" /><path d="M9 4v14M15 6v14" /></Svg>;
export const HistoryIcon = () => <Svg><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l3 2" /></Svg>;
export const ProfileIcon = () => <Svg><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-7 8-7s8 3 8 7" /></Svg>;
export const DashboardIcon = () => <Svg><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></Svg>;
export const ClientsIcon = () => <Svg><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.5 3-6 6.5-6s6.5 2.5 6.5 6" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5c2 .7 3.5 2.6 3.5 5.5" /></Svg>;
export const DroneIcon = () => <Svg><circle cx="5" cy="5" r="2.5" /><circle cx="19" cy="5" r="2.5" /><circle cx="5" cy="19" r="2.5" /><circle cx="19" cy="19" r="2.5" /><path d="M7 7l3 3M17 7l-3 3M7 17l3-3M17 17l-3-3" /><rect x="9.5" y="9.5" width="5" height="5" rx="1.5" /></Svg>;
export const BarnIcon = () => <Svg><path d="M3 21V9l9-6 9 6v12" /><path d="M8 21v-7h8v7" /><path d="M8 14l8 7M16 14l-8 7" /></Svg>;
export const UsersIcon = () => <Svg><path d="M12 3 4 6v5c0 5 3.4 8.6 8 10 4.6-1.4 8-5 8-10V6l-8-3Z" /><path d="m9 12 2 2 4-4" /></Svg>;
export const DropIcon = () => <Svg><path d="M12 3s6 6.2 6 11a6 6 0 0 1-12 0c0-4.8 6-11 6-11Z" /><path d="M9.5 15a2.8 2.8 0 0 0 2.5 2.5" /></Svg>;
export const PlayIcon = () => <Svg><circle cx="12" cy="12" r="9" /><path d="m10 8.5 5.5 3.5L10 15.5v-7Z" /></Svg>;
export const SyncIcon = () => <Svg><path d="M20 8a8 8 0 0 0-14.5-2.5L4 7" /><path d="M4 3v4h4" /><path d="M4 16a8 8 0 0 0 14.5 2.5L20 17" /><path d="M20 21v-4h-4" /></Svg>;
export const InstallIcon = () => <Svg><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4 2.6-2.6Z" /></Svg>;
export const CheckIcon = ({ size = 20 }: { size?: number }) => <Svg size={size}><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.8 2.8L16 9.5" /></Svg>;
export const InfoIcon = ({ size = 20 }: { size?: number }) => <Svg size={size}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7.5v.01" /></Svg>;
export const AlertIcon = ({ size = 20 }: { size?: number }) => <Svg size={size}><path d="M12 3 2 20h20L12 3Z" /><path d="M12 10v4.5M12 17.5v.01" /></Svg>;
export const CloseIcon = ({ size = 18 }: { size?: number }) => <Svg size={size}><path d="M6 6l12 12M18 6 6 18" /></Svg>;
export const ChevronDownIcon = ({ size = 18 }: { size?: number }) => <Svg size={size}><path d="m6 9 6 6 6-6" /></Svg>;
export const ChevronRightIcon = ({ size = 16 }: { size?: number }) => <Svg size={size}><path d="m9 6 6 6-6 6" /></Svg>;
export const LogoutIcon = ({ size = 20 }: { size?: number }) => <Svg size={size}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5M21 12H9" /></Svg>;
export const PlusIcon = ({ size = 20 }: { size?: number }) => <Svg size={size}><path d="M12 5v14M5 12h14" /></Svg>;
export const SpinnerIcon = ({ size = 20 }: { size?: number }) => <span className="anim-spin inline-block"><Svg size={size}><path d="M12 3a9 9 0 1 0 9 9" /></Svg></span>;
export const ChevronLeftIcon = ({ size = 18 }: { size?: number }) => <Svg size={size}><path d="m15 6-6 6 6 6" /></Svg>;
export const PanelIcon = ({ size = 20 }: { size?: number }) => <Svg size={size}><rect x="3" y="4" width="18" height="16" rx="2.5" /><path d="M9 4v16" /></Svg>;
export const VoiceIcon = ({ size = 20 }: { size?: number }) => <Svg size={size}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></Svg>;
export const LeafIcon = ({ size = 24 }: { size?: number }) => <Svg size={size}><path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15" /><path d="M5 19c3-5 6-8 10-10" /></Svg>;

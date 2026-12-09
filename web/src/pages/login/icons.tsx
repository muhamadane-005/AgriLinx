import { Svg as BaseSvg } from '../../ui/icons';

export { SpinnerIcon } from '../../ui/icons';
const Svg = ({ children, size = 20 }: { children: React.ReactNode; size?: number }) => <BaseSvg size={size}>{children}</BaseSvg>;
export const MailIcon = () => <Svg><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m4 7 8 6 8-6" /></Svg>;
export const LockIcon = () => <Svg><rect x="4" y="11" width="16" height="10" rx="3" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></Svg>;
export const EyeIcon = () => <Svg><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></Svg>;
export const EyeOffIcon = () => <Svg><path d="M3 3l18 18" /><path d="M10.6 6.1A10 10 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.6 7.6A16 16 0 0 0 2 12s3.6 7 10 7a9.5 9.5 0 0 0 4-.9" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></Svg>;
export const AlertIcon = () => <Svg size={18}><circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 16.5v.01" /></Svg>;
export const ArrowIcon = () => <Svg><path d="M5 12h14M13 6l6 6-6 6" /></Svg>;

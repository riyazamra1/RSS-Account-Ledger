import React from 'react';

export const DEFAULT_APP_LOGO_URL =
  '/assets/aistudio/Razeen_Smart_Solution_Account_Ledger_Logo_9737323b.png';

interface RSSLogoProps {
  size?: number;
  className?: string;
  showWordmark?: boolean;
  subtitle?: string;
  variant?: 'default' | 'monochrome' | 'light';
  customLogoUrl?: string;
}

/**
 * Official Razeen Smart Solution Account Ledger Logo.
 * Defaults to the official Razeen Smart Solution Account Ledger image everywhere,
 * allows custom company logo override, and keeps a crisp vector SVG fallback on load failure.
 */
export const RSSLogo: React.FC<RSSLogoProps> = ({
  size = 38,
  className = '',
  showWordmark = false,
  subtitle,
  variant = 'default',
  customLogoUrl,
}) => {
  const resolvedLogoUrl = customLogoUrl?.trim() || DEFAULT_APP_LOGO_URL;
  const [imgError, setImgError] = React.useState(false);

  React.useEffect(() => {
    setImgError(false);
  }, [resolvedLogoUrl]);

  const isMono = variant === 'monochrome';
  const isLight = variant === 'light';

  const bgPrimary = isMono ? '#0F172A' : isLight ? '#FFFFFF' : '#064E3B';
  const bgSecondary = isMono ? '#1E293B' : isLight ? '#F8FAFC' : '#065F46';
  const accentEmerald = isMono ? '#E2E8F0' : isLight ? '#059669' : '#10B981';
  const accentGold = isMono ? '#94A3B8' : isLight ? '#047857' : '#34D399';
  const borderStroke = isMono ? '#334155' : isLight ? '#CBD5E1' : '#059669';
  const inkColor = isLight ? '#064E3B' : '#FFFFFF';

  const uid = React.useId().replace(/:/g, '');

  const iconVisual = !imgError ? (
    <img
      src={resolvedLogoUrl}
      alt="Razeen Smart Solution Account Ledger Logo"
      onError={() => setImgError(true)}
      style={{ height: size, width: 'auto', minWidth: size }}
      className={`shrink-0 rounded-lg object-contain border border-slate-200 dark:border-slate-700 bg-white px-0.5 py-0.5 ${
        showWordmark ? '' : className
      }`}
    />
  ) : (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${showWordmark ? '' : className}`}
      aria-label="RSS Account Ledger Logo"
    >
      <defs>
        <linearGradient id={`rss-bg-${uid}`} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={bgPrimary} />
          <stop offset="100%" stopColor={bgSecondary} />
        </linearGradient>
        <linearGradient id={`rss-accent-${uid}`} x1="12" y1="10" x2="52" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={accentGold} />
          <stop offset="100%" stopColor={accentEmerald} />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="14"
        fill={`url(#rss-bg-${uid})`}
        stroke={borderStroke}
        strokeWidth="1.5"
      />
      <rect
        x="8"
        y="8"
        width="48"
        height="48"
        rx="9"
        stroke={accentEmerald}
        strokeOpacity="0.28"
        strokeWidth="1"
      />
      <path d="M15 17H49" stroke={`url(#rss-accent-${uid})`} strokeWidth="2.5" strokeLinecap="round" />
      <rect x="15" y="12.5" width="11" height="2" rx="1" fill={accentGold} fillOpacity="0.9" />
      <rect x="40" y="12.5" width="9" height="2" rx="1" fill={accentEmerald} fillOpacity="0.65" />
      <text
        x="32"
        y="37.5"
        textAnchor="middle"
        fill={inkColor}
        fontFamily="'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif"
        fontWeight="800"
        fontSize="18.5"
        letterSpacing="0.8"
      >
        RSS
      </text>
      <path d="M15 44.5H49" stroke={`url(#rss-accent-${uid})`} strokeWidth="2" strokeLinecap="round" />
      <path d="M21 49.5H43" stroke={accentGold} strokeWidth="2" strokeLinecap="round" strokeOpacity="0.85" />
    </svg>
  );

  if (!showWordmark) {
    return iconVisual;
  }

  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`}>
      {iconVisual}
      <div className="min-w-0 leading-tight">
        <div className="flex items-center gap-1.5">
          <span className="font-bold tracking-tight text-slate-900 dark:text-slate-100 text-sm sm:text-base whitespace-nowrap">
            RSS Account Ledger
          </span>
        </div>
        {subtitle && (
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
            {subtitle}
          </p>
        )}
      </div>
    </div>
  );
};

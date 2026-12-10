import React from 'react';

export function FlagUK({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={Math.round(size * 0.72)}
      viewBox="0 0 28 20"
      className="shrink-0 rounded-[3px] shadow-[0_0_0_0.5px_rgba(0,0,0,0.12)]"
      aria-hidden="true"
    >
      <rect width="28" height="20" fill="#012169" />
      <path d="M0 0L28 20M28 0L0 20" stroke="#FFFFFF" strokeWidth="3.6" />
      <path d="M0 0L28 20M28 0L0 20" stroke="#C8102E" strokeWidth="1.8" />
      <path d="M14 0V20M0 10H28" stroke="#FFFFFF" strokeWidth="6" />
      <path d="M14 0V20M0 10H28" stroke="#C8102E" strokeWidth="3.4" />
    </svg>
  );
}

export function FlagRO({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={Math.round(size * 0.72)}
      viewBox="0 0 28 20"
      className="shrink-0 rounded-[3px] shadow-[0_0_0_0.5px_rgba(0,0,0,0.12)]"
      aria-hidden="true"
    >
      <rect width="9.33" height="20" x="0" fill="#002B7F" />
      <rect width="9.34" height="20" x="9.33" fill="#FCD116" />
      <rect width="9.33" height="20" x="18.67" fill="#CE1126" />
    </svg>
  );
}

export function ViewfinderIcon({
  size = 22,
  color = 'currentColor',
  strokeWidth = 2.1,
}: {
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 8V6.4C4 5.07452 5.07452 4 6.4 4H8M16 4H17.6C18.9255 4 20 5.07452 20 6.4V8M20 16V17.6C20 18.9255 18.9255 20 17.6 20H16M8 20H6.4C5.07452 20 4 18.9255 4 17.6V16"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FilledMapIcon({
  size = 22,
  color = 'currentColor',
}: {
  size?: number;
  color?: string;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3.5 5.6C3.5 5.02 3.86 4.5 4.41 4.3L8.5 2.8V18.4L4.63 19.81C3.99 20.04 3.5 19.57 3.5 18.89V5.6Z"
        fill={color}
      />
      <path d="M10 2.8L14 4.4V21.2L10 19.6V2.8Z" fill={color} />
      <path
        d="M15.5 4.4L19.37 2.99C20.01 2.76 20.5 3.23 20.5 3.91V17.2C20.5 17.78 20.14 18.3 19.59 18.5L15.5 20V4.4Z"
        fill={color}
      />
    </svg>
  );
}

export function FilledPersonIcon({
  size = 22,
  color = 'currentColor',
}: {
  size?: number;
  color?: string;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="7.5" r="4" fill={color} />
      <path
        d="M4.2 19.4C4.2 15.8 7.5 13.5 12 13.5C16.5 13.5 19.8 15.8 19.8 19.4C19.8 20.1 19.2 20.5 18.5 20.5H5.5C4.8 20.5 4.2 20.1 4.2 19.4Z"
        fill={color}
      />
    </svg>
  );
}

export function PinDiscIcon({
  size = 20,
  color = '#28CD41',
}: {
  size?: number;
  color?: string;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="7" r="3" stroke={color} strokeWidth="2" />
      <path d="M12 10V17" stroke={color} strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="12" cy="18.2" rx="6.5" ry="2.6" stroke={color} strokeWidth="1.9" />
    </svg>
  );
}

export function TrendBoxIcon({
  size = 20,
  color = '#28CD41',
}: {
  size?: number;
  color?: string;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3.5" y="4.5" width="17" height="15" rx="3.5" stroke={color} strokeWidth="1.9" />
      <path
        d="M7 14.5L10.2 11.2L12.7 13.5L17 9.2M17 9.2H14M17 9.2V12.2"
        stroke={color}
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function LeafFilledIcon({
  size = 16,
  color = '#28CD41',
}: {
  size?: number;
  color?: string;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M19.5 4.5C12.5 4.5 6.8 7.9 5.5 14.2C5.2 15.6 5.4 17 5.8 18.1C7.4 15.6 10.1 13.3 14.2 11.6C11 13.7 8.5 16.2 7.1 19.1C8.3 19.5 9.7 19.7 11.1 19.5C17.2 18.7 20.2 12.8 19.5 4.5Z"
        fill={color}
      />
    </svg>
  );
}

export function StarCircleIcon({
  size = 20,
  bgColor = '#28CD41',
}: {
  size?: number;
  bgColor?: string;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill={bgColor} />
      <path
        d="M12 6.2L13.72 9.69L17.58 10.25L14.79 12.97L15.45 16.81L12 14.99L8.55 16.81L9.21 12.97L6.42 10.25L10.28 9.69L12 6.2Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function ShieldLockIcon({
  size = 18,
  color = '#8E8E93',
}: {
  size?: number;
  color?: string;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 2.8L4.8 5.8V11.6C4.8 16.2 7.86 20.32 12 21.6C16.14 20.32 19.2 16.2 19.2 11.6V5.8L12 2.8Z"
        fill={color}
      />
      <circle cx="12" cy="10.6" r="1.7" fill="#FFFFFF" />
      <path
        d="M11.1 11.8H12.9L13.3 15.2H10.7L11.1 11.8Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function ContrastHalfIcon({
  size = 19,
  color = '#28CD41',
}: {
  size?: number;
  color?: string;
}) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke={color} strokeWidth="2" />
      <path d="M12 3A9 9 0 0 1 12 21V3Z" fill={color} />
    </svg>
  );
}

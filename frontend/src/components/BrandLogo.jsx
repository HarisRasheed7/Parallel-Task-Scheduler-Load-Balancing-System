import React from "react";

/**
 * BrandLogo.jsx
 * High-definition multi-layer vector emblem for the
 * Parallel Task Scheduling & Load Balancing System.
 */
export default function BrandLogo({ size = 40 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="brand-logo-svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="hdBgGrad" x1="12" y1="8" x2="116" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E40AF" />
          <stop offset="55%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#0EA5E9" />
        </linearGradient>
        <linearGradient id="hdHubGrad" x1="34" y1="23" x2="94" y2="43" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#E0F2FE" />
        </linearGradient>
        <linearGradient id="hdOrangeBar" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#F97316" />
        </linearGradient>
        <linearGradient id="hdWhiteBar" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#BAE6FD" />
        </linearGradient>
      </defs>

      <rect x="4" y="4" width="120" height="120" rx="28" fill="url(#hdBgGrad)" />
      <rect x="6" y="6" width="116" height="116" rx="26" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="2" />
      <rect x="14" y="14" width="100" height="100" rx="20" stroke="#FFFFFF" strokeOpacity="0.14" strokeWidth="1.5" strokeDasharray="6 4" />

      <rect x="34" y="23" width="60" height="20" rx="6" fill="url(#hdHubGrad)" />
      <circle cx="44" cy="33" r="3.5" fill="#F97316" />
      <rect x="52" y="30.5" width="32" height="5" rx="2.5" fill="#1D4ED8" fillOpacity="0.88" />

      <path
        d="M64 43V56M64 56H28V68M64 56H52V68M64 56H76V68M64 56H100V68"
        stroke="#FFFFFF"
        strokeOpacity="0.92"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="64" cy="56" r="4.2" fill="#FBBF24" />

      <rect x="20" y="69" width="16" height="36" rx="5" fill="url(#hdWhiteBar)" />
      <rect x="44" y="69" width="16" height="36" rx="5" fill="url(#hdOrangeBar)" />
      <rect x="68" y="69" width="16" height="36" rx="5" fill="url(#hdWhiteBar)" />
      <rect x="92" y="69" width="16" height="36" rx="5" fill="url(#hdOrangeBar)" />

      <circle cx="28" cy="77" r="2.5" fill="#1E40AF" />
      <circle cx="52" cy="77" r="2.5" fill="#FFFFFF" />
      <circle cx="76" cy="77" r="2.5" fill="#1E40AF" />
      <circle cx="100" cy="77" r="2.5" fill="#FFFFFF" />
    </svg>
  );
}

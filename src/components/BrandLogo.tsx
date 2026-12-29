import { useState } from 'react';
import { BRAND_ASSETS, COMPANY_INFO } from '../lib/constants.ts';

interface BrandLogoProps {
  variant?: 'blue_green' | 'red';
  size?: 'sm' | 'md' | 'lg';
}

export function BrandLogo({ variant = 'blue_green', size = 'sm' }: BrandLogoProps) {
  const [failed, setFailed] = useState(false);
  const src = variant === 'red' ? BRAND_ASSETS.logoRed : BRAND_ASSETS.logoBlueGreen;

  const dimensions =
    size === 'lg'
      ? 'h-12 w-28'
      : size === 'md'
        ? 'h-10 w-24'
        : 'h-8 w-20';

  if (failed) {
    return (
      <div
        className={`${dimensions} flex items-center justify-center rounded-md bg-white px-2 text-xs font-bold tracking-tight text-black`}
      >
        <span className={variant === 'red' ? 'text-[#DC2626]' : 'text-[#2563EB]'}>Mayor</span>
      </div>
    );
  }

  return (
    <div
      className={`${dimensions} relative shrink-0 overflow-hidden rounded-md bg-white ring-1 ring-white/15`}
    >
      <img
        src={src}
        alt={`${COMPANY_INFO.name} official logo`}
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full scale-[1.35] object-cover object-center"
      />
    </div>
  );
}

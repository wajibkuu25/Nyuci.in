import React, { useState } from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'lg';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'sm' }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const dim = size === 'lg' ? 'h-14 w-14 rounded-2xl' : 'h-8 w-8 rounded-lg';

  if (imgFailed) {
    return (
      <div
        className={`${dim} flex shrink-0 items-center justify-center bg-[#0b6e8a] text-white border border-white/20`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 64 64" className="h-3/4 w-3/4">
          <circle cx="32" cy="32" r="20" fill="none" stroke="currentColor" strokeWidth="4" />
          <circle cx="32" cy="32" r="11" fill="none" stroke="currentColor" strokeWidth="4" />
          <path d="M44 30c4 5 6 8 6 12a6 6 0 1 1-12 0c0-4 2-7 6-12Z" fill="currentColor" />
        </svg>
      </div>
    );
  }

  return (
    <img
      src="/src/assets/images/nyuci_in_logo_1794712185729.jpg"
      alt="Logo Nyuci.in"
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`${dim} shrink-0 object-cover border border-white/25 bg-[#0b6e8a]`}
    />
  );
};

import React from 'react';

/**
 * NetScope Brand Logo Component
 * Incorporates the official brand logo:
 * - Beveled metallic chrome "Net"
 * - Neon green "Scope"
 * - Glowing radar scope target reticle encircling the 'o'
 */
export default function Logo({ size = 'md', className = '' }) {
  // Height sizing - increased for prominent visibility
  const heights = {
    sm: 'h-8 sm:h-9',
    md: 'h-11 sm:h-13',
    lg: 'h-14 sm:h-16',
    xl: 'h-18 sm:h-20',
  };

  const currentHeight = heights[size] || heights.md;

  return (
    <div className={`flex items-center select-none ${className}`}>
      {/* Official NetScope Logo Image */}
      <img
        src="/netscope-logo-transparent.png"
        alt="NetScope"
        className={`${currentHeight} w-auto object-contain drop-shadow-[0_0_18px_rgba(168,255,0,0.35)] transition-transform duration-300 hover:scale-[1.02]`}
        onError={(e) => {
          e.currentTarget.src = '/netscope-logo-clean.png';
        }}
      />
    </div>
  );
}

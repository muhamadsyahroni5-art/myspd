import React from 'react';

interface PageBackdropProps {
  variant?: 'workspace' | 'auth';
}

export const PageBackdrop: React.FC<PageBackdropProps> = ({ variant = 'workspace' }) => {
  const isAuth = variant === 'auth';

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 overflow-hidden pointer-events-none select-none no-print"
    >
      {/* Cyan-Teal to Mint-Ivory Base Gradient Harmonized with Header Banner */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(165deg, #0b6d85 0%, #169891 26%, #66c2b1 52%, #d8f0ea 76%, #f3f9f7 100%)',
        }}
      />

      {/* Ambient Edge-to-Edge Soft-Focus Layer */}
      <img
        src="/assets/aistudio/Screenshot_2026-12-04_214611_77278100.png"
        alt=""
        className="absolute inset-0 w-full h-full object-cover object-center scale-110 blur-2xl opacity-55 mix-blend-soft-light"
      />

      {/* Horizontal Cyan-to-Emerald Color Wash Echoing Top Banner */}
      <div
        className="absolute inset-0 opacity-45"
        style={{
          background:
            'linear-gradient(115deg, rgba(14, 128, 154, 0.42) 0%, rgba(23, 162, 158, 0.25) 45%, rgba(45, 198, 143, 0.22) 100%)',
        }}
      />

      {/* Sharp Framed Artwork Positioned Below Header (Workspace) or Full Viewport (Auth) */}
      <div
        className={`absolute bottom-0 right-0 flex justify-center items-end ${
          isAuth ? 'inset-y-0 left-0' : 'top-20 sm:top-24 lg:top-[108px] left-0 lg:left-68'
        }`}
      >
        <img
          src="/assets/aistudio/Screenshot_2026-12-04_214611_77278100.png"
          alt=""
          className={`h-full w-full object-cover sm:object-contain object-bottom backdrop-ambient-motion ${
            isAuth ? 'opacity-85' : 'opacity-72'
          }`}
          style={{
            maskImage:
              'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.8) 14%, rgba(0,0,0,1) 30%, rgba(0,0,0,1) 70%, rgba(0,0,0,0.8) 86%, transparent 100%)',
            WebkitMaskImage:
              'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.8) 14%, rgba(0,0,0,1) 30%, rgba(0,0,0,1) 70%, rgba(0,0,0,0.8) 86%, transparent 100%)',
          }}
        />
      </div>

      {/* Subtle Warm Gold & Mint Sunbeam Glow Matching Header Illustration */}
      <div
        className="absolute -top-20 right-1/4 w-[520px] h-[520px] rounded-full blur-3xl opacity-30"
        style={{
          background:
            'radial-gradient(circle, rgba(255,218,108,0.45) 0%, rgba(45,212,191,0.22) 48%, transparent 72%)',
        }}
      />

      {/* Calibrated Translucent Veil so Foreground Cards & Typography Stay Crisp */}
      <div
        className="absolute inset-0"
        style={{
          background: isAuth
            ? 'linear-gradient(180deg, rgba(236, 248, 247, 0.22) 0%, rgba(242, 250, 248, 0.30) 55%, rgba(247, 251, 249, 0.44) 100%)'
            : 'linear-gradient(180deg, rgba(235, 247, 246, 0.32) 0%, rgba(241, 249, 247, 0.44) 52%, rgba(246, 250, 249, 0.56) 100%)',
        }}
      />
    </div>
  );
};

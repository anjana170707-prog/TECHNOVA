import { motion } from 'framer-motion';

export function BrandLogo({ showWordmark = true, className = '' }: { showWordmark?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <motion.svg
        width="26"
        height="26"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        whileHover={{ rotate: 12, scale: 1.05 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        aria-hidden="true"
      >
        <rect x="2" y="2" width="28" height="28" rx="7" className="fill-blue-600/15 stroke-blue-500" strokeWidth="1.75" />
        <path
          d="M9 11H23M16 11V22M11 22H21"
          stroke="url(#tnv-grad)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <defs>
          <linearGradient id="tnv-grad" x1="9" y1="11" x2="23" y2="22" gradientUnits="userSpaceOnUse">
            <stop stopColor="#38BDF8" />
            <stop offset="0.55" stopColor="#3B82F6" />
            <stop offset="1" stopColor="#8B5CF6" />
          </linearGradient>
        </defs>
      </motion.svg>
      {showWordmark && (
        <span className="font-bold tracking-tight text-lg text-slate-900 dark:text-white whitespace-nowrap shrink-0">
          TECHNOVA
        </span>
      )}
    </span>
  );
}

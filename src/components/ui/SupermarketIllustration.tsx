import { motion } from 'framer-motion';

export function SupermarketIllustration() {
  return (
    <div className="relative w-full max-w-lg mx-auto select-none">
      {/* Ambient glow */}
      <div className="absolute -inset-6 bg-[#54D6D0]/20 blur-3xl rounded-full pointer-events-none" />

      <motion.svg
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        viewBox="0 0 520 420"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="relative w-full h-auto drop-shadow-2xl"
      >
        <defs>
          <linearGradient id="storeRoof" x1="60" y1="60" x2="460" y2="140" gradientUnits="userSpaceOnUse">
            <stop stopColor="#54D6D0" />
            <stop offset="1" stopColor="#8B68F5" />
          </linearGradient>
          <linearGradient id="storeBody" x1="90" y1="130" x2="430" y2="350" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FFFFFF" stopOpacity="0.96" />
            <stop offset="1" stopColor="#EFEAFE" stopOpacity="0.92" />
          </linearGradient>
          <linearGradient id="glassCard" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#FFFFFF" stopOpacity="0.24" />
            <stop offset="1" stopColor="#FFFFFF" stopOpacity="0.08" />
          </linearGradient>
        </defs>

        {/* Ground shadow */}
        <ellipse cx="260" cy="366" rx="205" ry="22" fill="#231249" fillOpacity="0.45" />

        {/* Store main structure */}
        <rect x="92" y="135" width="336" height="218" rx="22" fill="url(#storeBody)" />

        {/* Canopy / Awning */}
        <path
          d="M72 135C72 110 92 92 116 92H404C428 92 448 110 448 135V154H72V135Z"
          fill="url(#storeRoof)"
        />
        {/* Awning stripes */}
        <path d="M122 92H164L154 154H112L122 92Z" fill="#FFFFFF" fillOpacity="0.22" />
        <path d="M206 92H248L238 154H196L206 92Z" fill="#FFFFFF" fillOpacity="0.22" />
        <path d="M290 92H332L322 154H280L290 92Z" fill="#FFFFFF" fillOpacity="0.22" />
        <path d="M374 92H416L406 154H364L374 92Z" fill="#FFFFFF" fillOpacity="0.22" />

        {/* Store sign */}
        <rect x="150" y="54" width="220" height="46" rx="14" fill="#111118" />
        <rect x="154" y="58" width="212" height="38" rx="11" stroke="#54D6D0" strokeOpacity="0.5" strokeWidth="1.5" />
        <text
          x="260"
          y="83"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="16"
          fontWeight="800"
          fontFamily="Plus Jakarta Sans, sans-serif"
          letterSpacing="0.8"
        >
          VYAPARMANTRA MART
        </text>

        {/* Left display window with supermarket shelves */}
        <rect x="116" y="176" width="168" height="128" rx="14" fill="#37216B" fillOpacity="0.08" stroke="#7047E8" strokeOpacity="0.25" strokeWidth="2" />
        {/* Shelf 1 */}
        <rect x="128" y="218" width="144" height="5" rx="2.5" fill="#7047E8" fillOpacity="0.35" />
        <rect x="136" y="192" width="22" height="26" rx="4" fill="#7047E8" />
        <rect x="164" y="196" width="18" height="22" rx="4" fill="#54D6D0" />
        <rect x="188" y="190" width="24" height="28" rx="4" fill="#F59E0B" />
        <rect x="218" y="195" width="20" height="23" rx="4" fill="#EC4899" />
        <rect x="244" y="193" width="18" height="25" rx="4" fill="#7047E8" fillOpacity="0.7" />

        {/* Shelf 2 */}
        <rect x="128" y="272" width="144" height="5" rx="2.5" fill="#7047E8" fillOpacity="0.35" />
        <rect x="138" y="246" width="26" height="26" rx="5" fill="#54D6D0" />
        <rect x="170" y="242" width="20" height="30" rx="4" fill="#37216B" />
        <rect x="196" y="248" width="26" height="24" rx="4" fill="#10B981" />
        <rect x="228" y="244" width="32" height="28" rx="5" fill="#7047E8" />

        {/* Right glass entrance door & billing counter */}
        <rect x="304" y="176" width="100" height="177" rx="14" fill="#111118" />
        <rect x="314" y="186" width="80" height="110" rx="10" fill="#37216B" fillOpacity="0.85" />
        {/* Digital POS / UPI QR inside door */}
        <rect x="328" y="206" width="52" height="36" rx="6" fill="#54D6D0" fillOpacity="0.2" stroke="#54D6D0" strokeWidth="1.5" />
        <path d="M336 226L346 216L354 224L370 212" stroke="#54D6D0" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="384" cy="280" r="4" fill="#54D6D0" />

        {/* Shopping Cart in front */}
        <g transform="translate(54, 260)">
          <path
            d="M12 16H26L38 66H90L100 28H32"
            stroke="#54D6D0"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect x="42" y="34" width="16" height="24" rx="3" fill="#F59E0B" />
          <rect x="62" y="30" width="18" height="28" rx="3" fill="#FFFFFF" />
          <circle cx="44" cy="80" r="7" fill="#111118" stroke="#54D6D0" strokeWidth="3" />
          <circle cx="84" cy="80" r="7" fill="#111118" stroke="#54D6D0" strokeWidth="3" />
        </g>

        {/* Floating AI Revenue Card (Top Left) */}
        <motion.g
          animate={{ y: [0, -6, 0] }}
          transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
        >
          <rect x="18" y="102" width="136" height="62" rx="14" fill="url(#glassCard)" stroke="#FFFFFF" strokeOpacity="0.35" />
          <circle cx="42" cy="133" r="14" fill="#54D6D0" fillOpacity="0.25" />
          <path d="M36 135L41 130L45 133L50 127" stroke="#54D6D0" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <text x="64" y="126" fill="#E0D7FF" fontSize="10" fontWeight="600" fontFamily="Inter, sans-serif">
            Today&apos;s Profit
          </text>
          <text x="64" y="145" fill="#FFFFFF" fontSize="15" fontWeight="800" fontFamily="Plus Jakarta Sans, sans-serif">
            +24.8% ↑
          </text>
        </motion.g>

        {/* Floating AI Assistant Badge (Bottom Right) */}
        <motion.g
          animate={{ y: [0, 6, 0] }}
          transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
        >
          <rect x="358" y="294" width="146" height="58" rx="14" fill="#FFFFFF" fillOpacity="0.96" />
          <circle cx="384" cy="323" r="14" fill="#7047E8" />
          <text x="384" y="327" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="800">
            AI
          </text>
          <text x="406" y="317" fill="#20202A" fontSize="11" fontWeight="700" fontFamily="Plus Jakarta Sans, sans-serif">
            Smart Restock
          </text>
          <text x="406" y="333" fill="#7047E8" fontSize="10" fontWeight="600" fontFamily="Inter, sans-serif">
            3 items ready to order
          </text>
        </motion.g>
      </motion.svg>
    </div>
  );
}

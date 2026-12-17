import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { formatINR } from '../../lib/format';

interface KpiCardProps {
  title: string;
  value: number;
  isCurrency?: boolean;
  subtitle?: string;
  icon: LucideIcon;
  accent?: 'purple' | 'cyan' | 'emerald' | 'amber' | 'rose' | 'indigo';
  delay?: number;
}

const ACCENT_MAP = {
  purple: {
    iconBg: 'bg-[#7047E8]/10 text-[#7047E8]',
    border: 'hover:border-[#7047E8]/35',
    pill: 'bg-[#7047E8]/10 text-[#7047E8]',
  },
  cyan: {
    iconBg: 'bg-[#54D6D0]/15 text-[#0F9690]',
    border: 'hover:border-[#54D6D0]/50',
    pill: 'bg-[#54D6D0]/15 text-[#0F9690]',
  },
  emerald: {
    iconBg: 'bg-emerald-500/10 text-emerald-600',
    border: 'hover:border-emerald-300',
    pill: 'bg-emerald-50 text-emerald-700',
  },
  amber: {
    iconBg: 'bg-amber-500/10 text-amber-600',
    border: 'hover:border-amber-300',
    pill: 'bg-amber-50 text-amber-700',
  },
  rose: {
    iconBg: 'bg-rose-500/10 text-rose-600',
    border: 'hover:border-rose-300',
    pill: 'bg-rose-50 text-rose-700',
  },
  indigo: {
    iconBg: 'bg-[#37216B]/10 text-[#37216B]',
    border: 'hover:border-[#37216B]/35',
    pill: 'bg-[#37216B]/10 text-[#37216B]',
  },
};

export function KpiCard({
  title,
  value,
  isCurrency = true,
  subtitle,
  icon: Icon,
  accent = 'purple',
  delay = 0,
}: KpiCardProps) {
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    const start = performance.now();
    const duration = 550;
    const from = displayValue;
    const to = value;
    let raf = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(from + (to - from) * eased);
      if (progress < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setDisplayValue(to);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  const theme = ACCENT_MAP[accent];

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay }}
      className={`bg-white rounded-2xl p-5 shadow-card border border-slate-100 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-soft ${theme.border}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{title}</p>
          <p className="mt-2 text-2xl font-extrabold text-[#20202A] tracking-tight truncate">
            {isCurrency ? formatINR(displayValue) : Math.round(displayValue).toLocaleString('en-IN')}
          </p>
        </div>
        <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${theme.iconBg}`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
      {subtitle && (
        <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between">
          <span className="text-xs font-medium text-slate-500 truncate">{subtitle}</span>
        </div>
      )}
    </motion.div>
  );
}

import { AlertCircle, CheckCircle2, Clock, MinusCircle, TrendingUp } from 'lucide-react';

/**
 * Quiet status indicator that always pairs iconography + text label
 * (never relies on color alone — WCAG 1.4.1).
 */
export function StatusPill({ status, label }) {
  const text = label || status;
  switch (status) {
    case 'Strong':
    case 'Comfortable':
    case 'correct':
    case 'verified':
    case 'mastered':
      return (
        <span className="pill pill-ok">
          <CheckCircle2 size={12} aria-hidden="true" />
          <span>{text}</span>
        </span>
      );
    case 'Weak':
    case 'Difficult':
    case 'incorrect':
      return (
        <span className="pill pill-bad">
          <AlertCircle size={12} aria-hidden="true" />
          <span>{text}</span>
        </span>
      );
    case 'Needs Improvement':
    case 'Needs speed improvement':
    case 'Developing':
    case 'difficult':
      return (
        <span className="pill pill-warn">
          <TrendingUp size={12} aria-hidden="true" />
          <span>{text}</span>
        </span>
      );
    case 'Pending':
    case 'scheduled':
    case 'estimated':
      return (
        <span className="pill pill-review">
          <Clock size={12} aria-hidden="true" />
          <span>{text}</span>
        </span>
      );
    default:
      return (
        <span className="pill">
          <MinusCircle size={12} aria-hidden="true" />
          <span>{text}</span>
        </span>
      );
  }
}

import { Check, X } from 'lucide-react';
import type { CriteriaStep } from '../../lib/types';

export interface MilestoneStepsProps {
  steps: CriteriaStep[];
  title?: string;
  countText: string;
  countColor?: string;
  hint: string;
  hintColor?: string;
  className?: string;
}

/**
 * W-04 MilestoneSteps — connected nodes adapted from the package-tracking stepper.
 * done = lime node with check, error = red node with cross (missing file), todo = hollow node.
 * The first incomplete node gets a soft halo that pulses at most three times.
 */
export function MilestoneSteps({
  steps,
  title = 'KELENGKAPAN DATA',
  countText,
  countColor = '#B4FF29',
  hint,
  hintColor = '#8A93A0',
  className,
}: MilestoneStepsProps) {
  const activeIndex = steps.findIndex((s) => s.state !== 'done');
  return (
    <div className={`milestone${className ? ` ${className}` : ''}`} data-done={steps.filter((s) => s.state === 'done').length}>
      <div className="ms-head">
        <span className="ms-title">{title}</span>
        <span className="ms-count" style={{ color: countColor }}>{countText}</span>
      </div>
      <div className="ms-track">
        {steps.map((step, i) => {
          if (i === steps.length - 1) return null;
          const filled = step.state === 'done' && steps[i + 1].state === 'done';
          return (
            <span
              key={`link-${step.key}`}
              className={`ms-link${filled ? ' is-filled' : ''}`}
              style={{
                left: `calc(20px + ${i} * (100% - 40px) / ${steps.length - 1} + 11px)`,
                width: `calc((100% - 40px) / ${steps.length - 1} - 22px)`,
              }}
              aria-hidden="true"
            />
          );
        })}
        {steps.map((step, i) => (
          <span
            key={step.key}
            className="ms-node-wrap"
            style={{ left: `calc(20px + ${i} * (100% - 40px) / ${steps.length - 1})` }}
          >
            <span
              className={`ms-node is-${step.state}${i === activeIndex ? ' is-active' : ''}`}
              data-state={step.state}
            >
              {step.state === 'done' && <Check size={11} strokeWidth={3} aria-hidden="true" />}
              {step.state === 'error' && <X size={11} strokeWidth={3} aria-hidden="true" />}
            </span>
            <span className={`ms-label is-${step.state}`}>{step.label}</span>
          </span>
        ))}
      </div>
      <div className="ms-hint" style={{ color: hintColor }}>{hint}</div>
    </div>
  );
}

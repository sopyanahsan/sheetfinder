import { completenessOf } from '../../lib/selectors';
import type { SpreadsheetItem } from '../../lib/types';

export interface CompletenessPipsProps {
  item: Pick<SpreadsheetItem, 'name' | 'job' | 'sourceType' | 'locationPath' | 'locationStatus' | 'tags' | 'todos'>;
  className?: string;
}

/**
 * Compact form of W-04 MilestoneSteps used on every card/row: five 7px pips for
 * Nama, Pekerjaan, Lokasi, Tag, Todolist plus the n/5 counter.
 */
export function CompletenessPips({ item, className }: CompletenessPipsProps) {
  const comp = completenessOf(item as SpreadsheetItem);
  const color = comp.done === 5 ? '#3E6B0E' : comp.hasError ? '#C0263A' : '#946200';
  return (
    <span
      className={`pips${className ? ` ${className}` : ''}`}
      title={comp.hint}
      role="img"
      aria-label={`Kelengkapan ${comp.done}/5. ${comp.hint}`}
      data-completeness={comp.done}
    >
      <span className="pips-dots" aria-hidden="true">
        {comp.steps.map((s) => (
          <i key={s.key} className={`pip is-${s.state}`} data-criterion={s.key} data-state={s.state} />
        ))}
      </span>
      <span className="pips-count" aria-hidden="true" style={{ color }}>{comp.done}/5</span>
    </span>
  );
}

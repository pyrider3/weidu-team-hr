import { ChevronLeft, ChevronRight } from 'lucide-react';
import { getCurrentYearMonth, shiftYearMonth } from '../lib/dates';
import { playTick } from '../lib/sound';

interface MonthPickerProps {
  value: string;
  onChange: (nextMonth: string) => void;
  disabled?: boolean;
}

export function MonthPicker({ value, onChange, disabled = false }: MonthPickerProps) {
  const current = getCurrentYearMonth();
  const [y, m] = /^\d{4}-\d{2}$/.test(value) ? value.split('-') : current.split('-');

  return (
    <div className="month-picker" role="group" aria-label="月份选择器" style={{ opacity: disabled ? 0.45 : 1 }}>
      <button
        type="button"
        className="month-picker-btn"
        disabled={disabled}
        aria-label="上一个月"
        onClick={() => {
          playTick();
          onChange(shiftYearMonth(value, -1));
        }}
      >
        <ChevronLeft size={15} />
      </button>

      <span className="month-picker-label tabular-nums">
        {y} · {m} 月
      </span>

      <button
        type="button"
        className="month-picker-btn"
        disabled={disabled}
        aria-label="下一个月"
        onClick={() => {
          playTick();
          onChange(shiftYearMonth(value, 1));
        }}
      >
        <ChevronRight size={15} />
      </button>

      {value !== current && !disabled ? (
        <button
          type="button"
          className="month-picker-now"
          onClick={() => {
            playTick();
            onChange(current);
          }}
        >
          本月
        </button>
      ) : null}
    </div>
  );
}

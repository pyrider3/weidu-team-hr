import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { playClick } from '../lib/sound';

export interface CustomSelectOption {
  value: string;
  label: string;
  hint?: string;
}

interface CustomSelectProps {
  id?: string;
  name?: string;
  value: string;
  options: CustomSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
}

export function CustomSelect({
  id,
  name,
  value,
  options,
  onChange,
  placeholder = '请选择',
  ariaLabel,
  disabled = false,
  className = '',
  style
}: CustomSelectProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});
  const [openUpward, setOpenUpward] = useState(false);

  const selectedIndex = useMemo(
    () => options.findIndex((o) => o.value === value),
    [options, value]
  );
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null;

  const updateMenuPosition = useCallback(() => {
    const trig = triggerRef.current;
    if (!trig) return;
    const rect = trig.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const flipUp = spaceBelow < 220 && spaceAbove > spaceBelow;
    const width = Math.max(150, rect.width);
    const maxW = window.innerWidth - 16;
    const clampedLeft = Math.min(Math.max(8, rect.left), Math.max(8, window.innerWidth - Math.min(width, maxW) - 8));

    setOpenUpward(flipUp);
    setMenuStyle({
      position: 'fixed',
      left: `${clampedLeft}px`,
      width: `${Math.min(width, maxW)}px`,
      ...(flipUp
        ? { bottom: `${Math.max(8, window.innerHeight - rect.top + 6)}px`, top: 'auto' }
        : { top: `${Math.min(window.innerHeight - 60, rect.bottom + 6)}px`, bottom: 'auto' })
    });
  }, []);

  const closeMenu = useCallback(() => {
    setOpen(false);
    const menuEl = menuRef.current as (HTMLDivElement & { hidePopover?: () => void }) | null;
    if (menuEl && typeof menuEl.hidePopover === 'function') {
      try {
        if (menuEl.matches(':popover-open')) menuEl.hidePopover();
      } catch {
        // Ignore if already closed
      }
    }
  }, []);

  const openMenu = useCallback(() => {
    if (disabled || options.length === 0) return;
    updateMenuPosition();
    setActiveIdx(selectedIndex >= 0 ? selectedIndex : 0);
    setOpen(true);

    const menuEl = menuRef.current as (HTMLDivElement & { showPopover?: () => void }) | null;
    if (menuEl && typeof menuEl.showPopover === 'function') {
      try {
        if (!menuEl.matches(':popover-open')) menuEl.showPopover();
      } catch {
        // Ignore fallback to fixed positioning
      }
    }
  }, [disabled, options.length, selectedIndex, updateMenuPosition]);

  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      closeMenu();
    };

    const handleReposition = () => updateMenuPosition();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu();
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    document.addEventListener('keydown', handleKey);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open, closeMenu, updateMenuPosition]);

  const handleSelectOption = (opt: CustomSelectOption) => {
    playClick();
    onChange(opt.value);
    closeMenu();
    triggerRef.current?.focus();
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openMenu();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(options.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Home') {
      e.preventDefault();
      setActiveIdx(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setActiveIdx(Math.max(0, options.length - 1));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const target = options[activeIdx];
      if (target) handleSelectOption(target);
    } else if (e.key === 'Tab') {
      closeMenu();
    }
  };

  return (
    <div className={`custom-select-wrap${open ? ' is-open' : ''}${className ? ` ${className}` : ''}`} style={style}>
      {name ? <input type="hidden" name={name} value={value} /> : null}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        disabled={disabled}
        className="custom-select-trigger"
        onClick={() => {
          playClick();
          if (open) closeMenu();
          else openMenu();
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className={`custom-select-value${!selectedOption ? ' is-placeholder' : ''}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown size={15} className="custom-select-chevron" aria-hidden="true" />
      </button>

      <div
        ref={menuRef}
        id={listId}
        role="listbox"
        aria-label={ariaLabel || placeholder}
        popover="manual"
        className={`custom-select-menu${open ? ' is-open' : ''}${openUpward ? ' is-upward' : ''}`}
        style={menuStyle}
      >
        {options.map((opt, idx) => {
          const isSelected = opt.value === value;
          const isActive = idx === activeIdx;
          return (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={isSelected}
              className={`custom-select-option${isSelected ? ' is-selected' : ''}${isActive ? ' is-active' : ''}`}
              onMouseEnter={() => setActiveIdx(idx)}
              onClick={() => handleSelectOption(opt)}
            >
              <span className="custom-select-option-main">
                <span>{opt.label}</span>
                {opt.hint ? <span className="custom-select-option-hint">{opt.hint}</span> : null}
              </span>
              {isSelected ? <Check size={14} className="custom-select-check" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Check, ChevronDown, Search, X, Plus } from 'lucide-react';
import { FilterOptionItem } from '../utils/propertyFilters';

interface MultiSelectFilterProps {
  label: string;
  placeholder: string;
  options: FilterOptionItem[];
  selectedValues: string[];
  onChangeSelected: (next: string[]) => void;
  searchText: string;
  onChangeSearchText: (text: string) => void;
  accentColor?: 'amber' | 'sky' | 'emerald';
  allowCustomValue?: boolean;
  testId?: string;
}

export const MultiSelectFilter: React.FC<MultiSelectFilterProps> = ({
  label,
  placeholder,
  options,
  selectedValues,
  onChangeSelected,
  searchText,
  onChangeSearchText,
  accentColor = 'amber',
  allowCustomValue = true,
  testId,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('touchstart', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('touchstart', handleClickOutside);
    };
  }, []);

  const normalizedSelectedSet = useMemo(
    () => new Set(selectedValues.map((v) => v.toLowerCase().trim())),
    [selectedValues]
  );

  const filteredOptions = useMemo(() => {
    const q = searchText.toLowerCase().trim();
    if (!q) return options;
    return options.filter((opt) => opt.value.toLowerCase().includes(q));
  }, [options, searchText]);

  const exactOptionExists = useMemo(() => {
    const q = searchText.toLowerCase().trim();
    if (!q) return true;
    return (
      options.some((opt) => opt.value.toLowerCase() === q) ||
      normalizedSelectedSet.has(q)
    );
  }, [options, searchText, normalizedSelectedSet]);

  const toggleOption = (val: string) => {
    const norm = val.toLowerCase().trim();
    if (!norm) return;
    if (normalizedSelectedSet.has(norm)) {
      onChangeSelected(selectedValues.filter((item) => item.toLowerCase().trim() !== norm));
    } else {
      onChangeSelected([...selectedValues, val.trim()]);
      // Clear search text after selecting so user can immediately tap more or type another value
      if (searchText) {
        onChangeSearchText('');
      }
    }
  };

  const removeChip = (val: string) => {
    const norm = val.toLowerCase().trim();
    onChangeSelected(selectedValues.filter((item) => item.toLowerCase().trim() !== norm));
  };

  const clearThisFilter = () => {
    onChangeSelected([]);
    onChangeSearchText('');
  };

  const chipColors =
    accentColor === 'sky'
      ? 'bg-sky-600/15 text-sky-900 dark:text-sky-200 border-sky-500/40'
      : accentColor === 'emerald'
      ? 'bg-emerald-600/15 text-emerald-900 dark:text-emerald-200 border-emerald-500/40'
      : 'bg-amber-600/15 text-amber-900 dark:text-amber-200 border-amber-500/40';

  const checkActiveBg =
    accentColor === 'sky'
      ? 'bg-sky-600 border-sky-600'
      : accentColor === 'emerald'
      ? 'bg-emerald-600 border-emerald-600'
      : 'bg-amber-600 border-amber-600';

  const hasValue = selectedValues.length > 0 || searchText.trim().length > 0;

  return (
    <div ref={containerRef} className="relative" data-testid={testId}>
      <div className="flex items-center justify-between gap-2 mb-1">
        <label className="block text-[11px] font-semibold theme-text-secondary truncate">
          {label}
        </label>
        <div className="flex items-center gap-1.5 shrink-0">
          {selectedValues.length > 0 && (
            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300">
              {selectedValues.length} selected
            </span>
          )}
          {hasValue && (
            <button
              type="button"
              onClick={clearThisFilter}
              className="text-[10px] font-semibold text-rose-600 dark:text-rose-400 hover:underline"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* Selected Chips Display */}
      {selectedValues.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-1.5">
          {selectedValues.map((val) => (
            <span
              key={val}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-semibold ${chipColors}`}
            >
              <span className="max-w-[160px] truncate">{val}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  removeChip(val);
                }}
                className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 transition"
                aria-label={`Remove ${val}`}
                title={`Remove ${val}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Searchable Trigger Input */}
      <div className="relative">
        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 theme-text-tertiary pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={searchText}
          onFocus={() => setIsOpen(true)}
          onClick={() => setIsOpen(true)}
          onChange={(e) => {
            onChangeSearchText(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setIsOpen(false);
            } else if (e.key === 'Enter' && searchText.trim()) {
              e.preventDefault();
              if (filteredOptions.length === 1) {
                toggleOption(filteredOptions[0].value);
              } else if (allowCustomValue && !exactOptionExists) {
                toggleOption(searchText.trim());
              }
            }
          }}
          placeholder={placeholder}
          className="w-full pl-8 pr-8 py-2 theme-bg-subtle border theme-border rounded-xl theme-text-main placeholder:text-stone-400 text-xs focus:outline-none focus:border-amber-500 transition min-h-[38px]"
        />
        <button
          type="button"
          onClick={() => {
            setIsOpen((prev) => !prev);
            if (!isOpen) inputRef.current?.focus();
          }}
          className="absolute inset-y-0 right-0 pr-2.5 flex items-center theme-text-tertiary hover:theme-text-main"
          aria-label={`Toggle ${label} options`}
        >
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {/* Multi-Select Dropdown (stays open while tapping multiple options!) */}
      {isOpen && (
        <div
          className="absolute left-0 right-0 mt-1 z-40 rounded-xl theme-bg-card border theme-border shadow-xl max-h-56 overflow-y-auto p-1.5 space-y-0.5"
          role="listbox"
          aria-multiselectable="true"
        >
          <div className="px-2 py-1 text-[10px] font-semibold theme-text-tertiary flex items-center justify-between border-b theme-border mb-1">
            <span>Tap to select multiple (no Enter needed)</span>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-amber-700 dark:text-amber-400 font-bold hover:underline"
            >
              Done
            </button>
          </div>

          {allowCustomValue && searchText.trim() && !exactOptionExists && (
            <button
              type="button"
              onClick={() => toggleOption(searchText.trim())}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left hover:bg-amber-500/10 text-amber-800 dark:text-amber-300 font-semibold transition"
            >
              <span className="flex items-center gap-1.5 truncate">
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Add filter "{searchText.trim()}"</span>
              </span>
              <span className="text-[10px] font-mono opacity-80">Custom</span>
            </button>
          )}

          {filteredOptions.length === 0 ? (
            <div className="px-3 py-3 text-center text-[11px] theme-text-tertiary">
              {searchText.trim()
                ? `Filtering live by "${searchText.trim()}"`
                : 'No existing options yet — type to filter or add'}
            </div>
          ) : (
            filteredOptions.map((opt) => {
              const isSelected = normalizedSelectedSet.has(opt.value.toLowerCase().trim());
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => toggleOption(opt.value)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left transition min-h-[36px] ${
                    isSelected
                      ? 'bg-amber-500/15 text-amber-950 dark:text-amber-200 font-bold'
                      : 'theme-text-main hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition ${
                        isSelected ? checkActiveBg : 'theme-border theme-bg-subtle'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3 text-white stroke-[3]" />}
                    </span>
                    <span className="truncate">{opt.value}</span>
                  </span>

                  <span className="text-[10px] font-mono theme-text-tertiary shrink-0">
                    {opt.count > 0 ? `(${opt.count})` : ''}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

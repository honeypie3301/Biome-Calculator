import React, { useState, useRef, useEffect } from "react";
import { ChevronDown, Check } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";

export interface EmberSelectOption {
  value: string;
  label: string;
}

export interface EmberSelectGroup {
  label: string;
  labelColorClass?: string;
  options: EmberSelectOption[];
}

interface EmberSelectProps {
  value: string;
  onChange: (value: string) => void;
  options?: EmberSelectOption[];
  groups?: EmberSelectGroup[];
  className?: string;
  buttonClassName?: string;
  menuClassName?: string;
  ariaLabel?: string;
}

export function EmberSelect({
  value,
  onChange,
  options,
  groups,
  className = "",
  buttonClassName = "",
  menuClassName = "",
  ariaLabel,
}: EmberSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const allOptions: EmberSelectOption[] = groups
    ? groups.flatMap((g) => g.options)
    : options || [];

  const selectedOption = allOptions.find((o) => o.value === value);

  const handleSelect = (val: string) => {
    onChange(val);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className={`relative w-full min-w-0 ${className}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full min-w-0 flex items-center justify-between gap-2 bg-[#0a0505] hover:bg-[#140a0a] border ${
          open ? "border-[#ff7043] ring-2 ring-[#ff7043]/25" : "border-[#521c16] hover:border-[#ff7043]/70"
        } rounded-lg pl-3.5 pr-3 py-2 text-[#ffab91] text-sm font-mono tracking-wide cursor-pointer transition-colors shadow-sm focus:outline-none ${buttonClassName}`}
      >
        <span className="truncate">{selectedOption ? selectedOption.label : value}</span>
        <ChevronDown
          className={`w-4 h-4 text-[#ff7043] shrink-0 transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.13, ease: [0.16, 1, 0.3, 1] }}
            role="listbox"
            className={`absolute left-0 right-0 z-50 mt-1.5 bg-[#0c0808] border border-[#521c16] rounded-xl shadow-2xl shadow-black/90 overflow-hidden ${menuClassName}`}
          >
            <div className="max-h-72 overflow-y-auto p-1.5 flex flex-col gap-0.5">
              {groups
                ? groups.map((group, gIdx) => (
                    <div key={group.label} className={gIdx > 0 ? "mt-1.5 pt-1.5 border-t border-[#221414]" : ""}>
                      <div
                        className={`px-2.5 py-1 text-xs font-mono font-bold tracking-wider uppercase select-none ${
                          group.labelColorClass || "text-[#ff7043]"
                        }`}
                      >
                        {group.label}
                      </div>
                      <div className="flex flex-col gap-0.5">
                        {group.options.map((opt) => {
                          const isSelected = opt.value === value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => handleSelect(opt.value)}
                              className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[13px] font-mono flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                isSelected
                                  ? "bg-[#2a130f] text-[#ffab91] border border-[#ff7043]/45 font-semibold"
                                  : "text-[#e8e0d5] border border-transparent hover:bg-[#1a0e0c] hover:text-white"
                              }`}
                            >
                              <span className="truncate">{opt.label}</span>
                              {isSelected && <Check className="w-3.5 h-3.5 text-[#ff7043] shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))
                : allOptions.map((opt) => {
                    const isSelected = opt.value === value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => handleSelect(opt.value)}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[13px] font-mono flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-[#2a130f] text-[#ffab91] border border-[#ff7043]/45 font-semibold"
                            : "text-[#e8e0d5] border border-transparent hover:bg-[#1a0e0c] hover:text-white"
                        }`}
                      >
                        <span className="truncate">{opt.label}</span>
                        {isSelected && <Check className="w-3.5 h-3.5 text-[#ff7043] shrink-0" />}
                      </button>
                    );
                  })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

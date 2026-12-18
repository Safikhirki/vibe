import { useEffect, useMemo, useRef, useState } from "react";

/**
 * Vibe It themed custom dropdown select.
 * Renders identically across iOS, Android, macOS, and Windows (never falls back to OS-native <select> popups).
 */
export function CustomSelect({
  value,
  onChange,
  options = [],
  placeholder = "Select an option",
  className = "",
  wrapperClassName = "w-full",
  menuClassName = "",
  searchable = false,
  searchPlaceholder = "Search...",
  ariaLabel,
  disabled = false,
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef(null);
  const searchRef = useRef(null);

  const normalizedOptions = useMemo(
    () =>
      options.map((opt) =>
        typeof opt === "object" && opt !== null
          ? { value: String(opt.value ?? ""), label: String(opt.label ?? opt.value ?? "") }
          : { value: String(opt), label: String(opt) }
      ),
    [options]
  );

  const stringValue = value === undefined || value === null ? "" : String(value);
  const selectedOption = normalizedOptions.find((o) => o.value === stringValue) || null;

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!searchable || !q) return normalizedOptions;
    return normalizedOptions.filter((o) => o.label.toLowerCase().includes(q));
  }, [normalizedOptions, query, searchable]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("touchstart", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    if (searchable && searchRef.current) {
      searchRef.current.focus();
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("touchstart", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, searchable]);

  const handleSelect = (nextVal) => {
    setOpen(false);
    if (onChange) onChange(nextVal);
  };

  return (
    <div ref={containerRef} className={`relative ${wrapperClassName}`}>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault();
          if (!disabled) setOpen((prev) => !prev);
        }}
        className={`flex w-full items-center justify-between gap-2 text-left transition outline-none ${
          className ||
          "rounded-lg border border-[#e8e1ee] bg-white px-4 py-3 text-sm font-normal text-ink"
        } ${open ? "border-vibe ring-2 ring-vibe/15" : "hover:border-[#cfc2dc]"} ${
          disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
        }`}
      >
        <span className={`truncate ${selectedOption ? "" : "text-[#9a90a6]"}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <svg
          className={`h-4 w-4 shrink-0 text-[#68636e] transition-transform duration-150 ${
            open ? "rotate-180 text-vibe" : ""
          }`}
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d="M5.5 7.5L10 12l4.5-4.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute left-0 right-0 top-full z-50 mt-1.5 min-w-[160px] overflow-hidden rounded-xl border border-[#e8e1ee] bg-white shadow-[0_14px_34px_rgba(40,12,72,0.14)] ${menuClassName}`}
        >
          {searchable && (
            <div className="border-b border-[#f0eaf6] bg-[#fcfbfe] p-2">
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                placeholder={searchPlaceholder}
                className="w-full rounded-lg border border-[#e8e1ee] bg-white px-3 py-1.5 text-xs font-normal text-ink outline-none focus:border-vibe"
              />
            </div>
          )}
          <div className="max-h-60 overflow-y-auto p-1.5">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-2 text-xs font-medium text-[#8a8096]">No matches found</div>
            ) : (
              filteredOptions.map((opt) => {
                const active = opt.value === stringValue;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleSelect(opt.value);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition ${
                      active
                        ? "bg-[#f4ecff] font-bold text-vibe"
                        : "font-medium text-ink hover:bg-[#faf7fc]"
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {active && (
                      <span className="shrink-0 text-[11px] font-extrabold text-vibe">✓</span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

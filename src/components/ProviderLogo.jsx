export function ProviderLogo({ providerKey, size = "md" }) {
  const dim =
    size === "lg"
      ? "h-12 w-12 rounded-2xl"
      : size === "sm"
      ? "h-8 w-8 rounded-lg"
      : "h-9 w-9 rounded-xl";

  const base = `${dim} shrink-0 grid place-items-center overflow-hidden shadow-2xs select-none`;

  switch (providerKey) {
    case "jazzcash":
      return (
        <div
          className={`${base} bg-[#1A1A1A] ring-1 ring-black/10`}
          aria-label="JazzCash"
        >
          <svg viewBox="0 0 48 48" className="h-full w-full">
            <rect width="48" height="48" fill="#1A1A1A" />
            <circle cx="38" cy="10" r="6" fill="#FBBF24" />
            <path d="M0 36L48 26V48H0V36Z" fill="#C8102E" />
            <text
              x="24"
              y="26"
              textAnchor="middle"
              fill="#FFFFFF"
              fontFamily="system-ui, -apple-system, sans-serif"
              fontWeight="900"
              fontSize="13"
              letterSpacing="-0.5"
            >
              Jazz
            </text>
            <text
              x="24"
              y="40"
              textAnchor="middle"
              fill="#FDE047"
              fontFamily="system-ui, -apple-system, sans-serif"
              fontWeight="800"
              fontSize="10"
              letterSpacing="0.2"
            >
              Cash
            </text>
          </svg>
        </div>
      );

    case "easypaisa":
      return (
        <div
          className={`${base} bg-[#00A859]`}
          aria-label="EasyPaisa"
        >
          <svg viewBox="0 0 48 48" className="h-full w-full">
            <rect width="48" height="48" fill="#00A859" />
            <text
              x="24"
              y="33"
              textAnchor="middle"
              fill="#FFFFFF"
              fontFamily="system-ui, -apple-system, sans-serif"
              fontWeight="900"
              fontSize="30"
              letterSpacing="-1"
            >
              e
            </text>
            <circle cx="35" cy="14" r="3.5" fill="#A7F3D0" />
          </svg>
        </div>
      );

    case "safepay":
      return (
        <div
          className={`${base} bg-[#0A2540]`}
          aria-label="Safepay"
        >
          <svg viewBox="0 0 48 48" className="h-full w-full">
            <rect width="48" height="48" fill="#0A2540" />
            <path
              d="M24 9L36 14V23.5C36 31 30.8 36.8 24 39.5C17.2 36.8 12 31 12 23.5V14L24 9Z"
              fill="#1E6FF5"
            />
            <path
              d="M24 14.5L31.5 17.6V23.3C31.5 28.1 28.3 31.8 24 33.7C19.7 31.8 16.5 28.1 16.5 23.3V17.6L24 14.5Z"
              fill="#0A2540"
              opacity="0.35"
            />
            <path
              d="M19.5 24.2L22.6 27.3L29 20.5"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      );

    case "fastpay":
      return (
        <div
          className={`${base} bg-[#0F172A]`}
          aria-label="PayFast PK"
        >
          <svg viewBox="0 0 48 48" className="h-full w-full">
            <rect width="48" height="48" fill="#0F172A" />
            <path
              d="M27 8L13 26H23L20.5 40L35 21H25L27 8Z"
              fill="#14B8A6"
            />
          </svg>
        </div>
      );

    case "postex":
      return (
        <div
          className={`${base} bg-[#111827]`}
          aria-label="PostEx"
        >
          <svg viewBox="0 0 48 48" className="h-full w-full">
            <rect width="48" height="48" fill="#111827" />
            <path d="M10 38L20 10H27L17 38H10Z" fill="#00D084" />
            <text
              x="29"
              y="30"
              textAnchor="middle"
              fill="#FFFFFF"
              fontFamily="system-ui, -apple-system, sans-serif"
              fontWeight="900"
              fontSize="14"
              letterSpacing="-0.5"
            >
              PX
            </text>
          </svg>
        </div>
      );

    case "leopards":
      return (
        <div
          className={`${base} bg-[#FACC15]`}
          aria-label="Leopards Courier"
        >
          <svg viewBox="0 0 48 48" className="h-full w-full">
            <rect width="48" height="48" fill="#FACC15" />
            <path d="M0 37H48V48H0V37Z" fill="#111827" />
            <text
              x="24"
              y="29"
              textAnchor="middle"
              fill="#111827"
              fontFamily="system-ui, -apple-system, sans-serif"
              fontWeight="900"
              fontSize="20"
              letterSpacing="-0.5"
            >
              LC
            </text>
            <circle cx="14" cy="12" r="2.2" fill="#111827" />
            <circle cx="21" cy="10" r="1.8" fill="#111827" />
            <circle cx="34" cy="12" r="2" fill="#111827" />
          </svg>
        </div>
      );

    case "tcs":
      return (
        <div
          className={`${base} bg-[#D32F2F]`}
          aria-label="TCS Express"
        >
          <svg viewBox="0 0 48 48" className="h-full w-full">
            <rect width="48" height="48" fill="#D32F2F" />
            <text
              x="24"
              y="30"
              textAnchor="middle"
              fill="#FFFFFF"
              fontFamily="system-ui, -apple-system, sans-serif"
              fontWeight="900"
              fontStyle="italic"
              fontSize="16"
              letterSpacing="0.3"
            >
              TCS
            </text>
          </svg>
        </div>
      );

    case "dex":
      return (
        <div
          className={`${base} bg-[#F85606]`}
          aria-label="Daraz Express"
        >
          <svg viewBox="0 0 48 48" className="h-full w-full">
            <rect width="48" height="48" fill="#F85606" />
            <text
              x="24"
              y="29"
              textAnchor="middle"
              fill="#FFFFFF"
              fontFamily="system-ui, -apple-system, sans-serif"
              fontWeight="900"
              fontSize="15"
              letterSpacing="-0.3"
            >
              DEX
            </text>
          </svg>
        </div>
      );

    case "trax":
      return (
        <div
          className={`${base} bg-[#0284C7]`}
          aria-label="Trax Logistics"
        >
          <svg viewBox="0 0 48 48" className="h-full w-full">
            <rect width="48" height="48" fill="#0284C7" />
            <path d="M9 36L19 12H25L15 36H9Z" fill="#38BDF8" opacity="0.65" />
            <text
              x="27"
              y="30"
              textAnchor="middle"
              fill="#FFFFFF"
              fontFamily="system-ui, -apple-system, sans-serif"
              fontWeight="900"
              fontSize="15"
              letterSpacing="0.2"
            >
              TX
            </text>
          </svg>
        </div>
      );

    case "mnp":
      return (
        <div
          className={`${base} bg-[#1E293B]`}
          aria-label="M&P Courier"
        >
          <svg viewBox="0 0 48 48" className="h-full w-full">
            <rect width="48" height="48" fill="#1E293B" />
            <rect y="36" width="48" height="12" fill="#EA580C" />
            <text
              x="24"
              y="28"
              textAnchor="middle"
              fill="#FFFFFF"
              fontFamily="system-ui, -apple-system, sans-serif"
              fontWeight="900"
              fontSize="14"
              letterSpacing="-0.5"
            >
              M&amp;P
            </text>
          </svg>
        </div>
      );

    case "meta_whatsapp":
      return (
        <div
          className={`${base} bg-[#25D366]`}
          aria-label="Meta WhatsApp"
        >
          <svg viewBox="0 0 48 48" className="h-full w-full">
            <rect width="48" height="48" fill="#25D366" />
            <path
              d="M24 10C16.27 10 10 16.05 10 23.51C10 26.2 10.82 28.7 12.23 30.8L10.7 37.2L17.34 35.48C19.34 36.56 21.6 37.02 24 37.02C31.73 37.02 38 30.97 38 23.51C38 16.05 31.73 10 24 10ZM31.1 29.02C30.8 29.86 29.36 30.63 28.65 30.73C28 30.82 27.18 30.86 26.27 30.57C25.72 30.4 25.01 30.16 24.11 29.77C20.32 28.14 17.85 24.3 17.66 24.04C17.47 23.79 16.12 22 16.12 20.15C16.12 18.3 17.09 17.39 17.44 17.01C17.79 16.63 18.2 16.53 18.46 16.53C18.71 16.53 18.97 16.53 19.19 16.54C19.42 16.55 19.74 16.45 20.05 17.2C20.37 17.97 21.13 19.83 21.22 20.02C21.32 20.21 21.38 20.43 21.25 20.69C21.12 20.95 21.06 21.11 20.87 21.33C20.68 21.55 20.47 21.82 20.3 21.99C20.11 22.18 19.91 22.39 20.13 22.77C20.35 23.15 21.12 24.4 22.25 25.41C23.71 26.71 24.94 27.11 25.32 27.3C25.7 27.49 25.92 27.46 26.14 27.2C26.36 26.94 27.09 26.09 27.34 25.71C27.59 25.33 27.85 25.39 28.2 25.52C28.55 25.65 30.42 26.57 30.8 26.76C31.18 26.95 31.43 27.04 31.53 27.2C31.62 27.36 31.62 28.18 31.1 29.02Z"
              fill="#FFFFFF"
            />
          </svg>
        </div>
      );

    default:
      return (
        <div className={`${base} bg-[#f3ebff] text-vibe font-extrabold text-xs`}>
          API
        </div>
      );
  }
}

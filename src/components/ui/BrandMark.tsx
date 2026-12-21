interface BrandMarkProps {
  className?: string;
}

/**
 * Custom geometric Digital Home mark: architectural roof + liquid-glass digital spark.
 */
export function BrandMark({ className = 'h-5 w-5' }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M4.5 11.2L12 4.8L19.5 11.2"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M6.8 11.6V18.2C6.8 19.08 7.52 19.8 8.4 19.8H15.6C16.48 19.8 17.2 19.08 17.2 18.2V11.6"
        stroke="currentColor"
        strokeOpacity="0.92"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 10.2L12.95 12.65L15.4 13.6L12.95 14.55L12 17L11.05 14.55L8.6 13.6L11.05 12.65L12 10.2Z"
        fill="currentColor"
      />
    </svg>
  );
}

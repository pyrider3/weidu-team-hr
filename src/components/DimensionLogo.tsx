export function DimensionLogo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#0f172a" />
      <path d="M16 5.5L25 10.7V21.3L16 26.5L7 21.3V10.7L16 5.5Z" stroke="#e8f1fb" strokeWidth="1.75" strokeLinejoin="round" />
      <path d="M16 11.4L20.8 14.2V19.8L16 22.6L11.2 19.8V14.2L16 11.4Z" fill="#c59a3a" />
      <path d="M16 5.5V11.4M25 10.7L20.8 14.2M7 10.7L11.2 14.2" stroke="#93c5fd" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

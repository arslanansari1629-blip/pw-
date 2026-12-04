interface StarsProps {
  value: number;
  count?: string;
}

export function StarRating({ value, count }: StarsProps) {
  return (
    <span className="stars" title={`${value} out of 5`}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
        <path d="M12 2l2.95 6.06 6.63.97-4.8 4.7 1.13 6.64L12 17.9 6.09 20.4l1.13-6.64-4.8-4.7 6.63-.97L12 2z" />
      </svg>
      {value.toFixed(1)}
      {count && <small>({count})</small>}
    </span>
  );
}

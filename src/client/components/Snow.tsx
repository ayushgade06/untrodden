import { memo } from 'react';

/** ≤ 18 CSS flakes; hidden with reduced motion. */
export const Snow = memo(function Snow({ count = 14 }: { count?: number }) {
  return (
    <div className="flakes" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i
          key={i}
          style={{
            left: `${(i * 37) % 100}%`,
            animationDuration: `${9 + ((i * 7) % 8)}s`,
            animationDelay: `${-((i * 1.7) % 9)}s`,
            opacity: 0.18 + ((i * 13) % 5) / 20,
            transform: `scale(${0.6 + ((i * 3) % 5) / 6})`,
          }}
        />
      ))}
    </div>
  );
});

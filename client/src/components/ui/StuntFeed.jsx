/**
 * Unobtrusive top-right stunt & combo notification feed matching Garage design tokens.
 */
export default function StuntFeed({ currentStunt, comboMultiplier = 1 }) {
  if (!currentStunt) return null;

  return (
    <div
      className="hud-animated"
      style={{
        position: 'absolute',
        top: '64px',
        right: '16px',
        zIndex: 25,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-end',
        gap: '6px',
        pointerEvents: 'none',
        fontFamily: 'var(--font-ui)',
        animation: 'stuntSlideIn 0.2s ease-out',
      }}
    >
      <div
        style={{
          background: 'var(--surface, rgba(16, 19, 24, 0.88))',
          backdropFilter: 'blur(8px)',
          padding: '8px 14px',
          borderRadius: 'var(--radius, 8px)',
          border: '1px solid var(--border, rgba(255, 255, 255, 0.14))',
          borderLeft: '3px solid var(--accent, #0066cc)',
          boxShadow: '0 6px 20px rgba(0, 0, 0, 0.45)',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          color: 'var(--text-primary, #f4f6f9)',
          fontWeight: 700,
          letterSpacing: '0.5px',
        }}
      >
        <span style={{ fontSize: '13px', textTransform: 'uppercase' }}>
          {currentStunt.title}
        </span>
        {currentStunt.points && (
          <span
            style={{
              background: 'rgba(0, 102, 204, 0.24)',
              border: '1px solid var(--accent, #0066cc)',
              padding: '2px 7px',
              borderRadius: '4px',
              fontSize: '12px',
              fontWeight: 700,
              color: '#6fb3ff',
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            +{currentStunt.points}
          </span>
        )}
      </div>

      {comboMultiplier > 1 && (
        <div
          style={{
            background: 'var(--accent, #0066cc)',
            color: '#ffffff',
            fontSize: '11px',
            fontWeight: 700,
            padding: '3px 10px',
            borderRadius: '4px',
            letterSpacing: '1px',
            textTransform: 'uppercase',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          COMBO x{comboMultiplier}
        </div>
      )}

      <style>{`
        @keyframes stuntSlideIn {
          0% { transform: translateX(12px); opacity: 0; }
          100% { transform: translateX(0); opacity: 1; }
        }
      `}</style>
    </div>
  );
}

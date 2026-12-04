import { useEffect, useRef } from 'react';
import { raceTelemetry } from '../../utils/store';

/**
 * Screen-edge Speed Lines & High-Speed / Nitro Vignette
 * Reads transient raceTelemetry inside rAF (zero React re-renders).
 */
export default function SpeedLines() {
  const canvasRef = useRef(null);
  const vignetteRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let animId;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const render = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const speedKmh = raceTelemetry.speedKmh;
      const isNitro = raceTelemetry.isNitro;
      const isAirborne = raceTelemetry.isAirborne;

      const triggerSpeed = 70;
      const speedFactor = Math.max(0, Math.min(1, (speedKmh - triggerSpeed) / 85));

      // Subtle radial vignette at high speed, tinted Bajaj blue during Nitro
      if (vignetteRef.current) {
        if (isNitro) {
          vignetteRef.current.style.opacity = '1';
          vignetteRef.current.style.background =
            'radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 52%, rgba(0, 102, 204, 0.36) 86%, rgba(0, 170, 255, 0.52) 100%)';
        } else if (speedFactor > 0.08) {
          vignetteRef.current.style.opacity = String((speedFactor * 0.65).toFixed(3));
          vignetteRef.current.style.background =
            'radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 58%, rgba(5, 8, 14, 0.55) 100%)';
        } else {
          vignetteRef.current.style.opacity = '0';
        }
      }

      const active = !prefersReducedMotion && (isNitro || isAirborne || speedFactor > 0.05);

      if (active) {
        const cx = canvas.width / 2;
        const cy = canvas.height / 2;
        const count = isNitro ? 48 : Math.floor(10 + speedFactor * 28);
        const maxRadius = Math.hypot(cx, cy);
        const innerRadius = Math.min(cx, cy) * (isNitro ? 0.52 : 0.66);

        ctx.lineWidth = isNitro ? 2.6 : 1.6;
        ctx.strokeStyle = isNitro ? 'rgba(77, 166, 255, 0.65)' : 'rgba(255, 255, 255, 0.35)';

        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const r1 = innerRadius + Math.random() * (maxRadius - innerRadius) * 0.45;
          const r2 = r1 + 60 + Math.random() * 140;

          const x1 = cx + Math.cos(angle) * r1;
          const y1 = cy + Math.sin(angle) * r1;
          const x2 = cx + Math.cos(angle) * r2;
          const y2 = cy + Math.sin(angle) * r2;

          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      }

      animId = requestAnimationFrame(render);
    };

    render();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <>
      <div
        ref={vignetteRef}
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 10,
          opacity: 0,
          transition: 'opacity 0.12s linear',
        }}
      />
      <canvas
        ref={canvasRef}
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 11,
        }}
      />
    </>
  );
}

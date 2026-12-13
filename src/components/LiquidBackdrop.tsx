import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

const VERT = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG = `
precision mediump float;
uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_mouse;

void main() {
  vec2 uv = gl_FragCoord.xy / u_res.xy;
  vec2 p = (uv - 0.5) * vec2(u_res.x / max(1.0, u_res.y), 1.0);
  vec2 m = (u_mouse - 0.5) * 0.6;

  float t = u_time * 0.28;
  float v = 0.0;
  v += sin(p.x * 2.4 + t + m.x * 1.4);
  v += sin(p.y * 2.8 - t * 1.1 + m.y * 1.2);
  v += sin((p.x + p.y) * 2.1 + t * 0.8);
  v += sin(length(p - m) * 4.2 - t * 1.5);
  v *= 0.25;

  float glowA = smoothstep(-0.35, 0.75, v);
  float glowB = smoothstep(0.15, 0.95, sin(v * 3.1415 + t));

  vec3 base = vec3(0.02, 0.026, 0.045);
  vec3 cobalt = vec3(0.08, 0.24, 0.64);
  vec3 gold = vec3(0.76, 0.58, 0.22);

  vec3 col = base + cobalt * glowA * 0.42 + gold * glowB * 0.16;
  float vignette = 1.0 - dot(p, p) * 0.55;
  col *= clamp(vignette, 0.35, 1.0);

  gl_FragColor = vec4(col, 1.0);
}
`;

export function LiquidBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mouseRef = useRef({ x: 0.5, y: 0.5 });
  const [paused, setPaused] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      mouseRef.current = {
        x: e.clientX / Math.max(1, window.innerWidth),
        y: 1 - e.clientY / Math.max(1, window.innerHeight)
      };
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
    if (!gl) return undefined;

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return undefined;

    const prog = gl.createProgram();
    if (!prog) return undefined;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const posLoc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, 'u_res');
    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uMouse = gl.getUniformLocation(prog, 'u_mouse');

    const resize = () => {
      const scale = 0.5;
      canvas.width = Math.max(320, Math.round(window.innerWidth * scale));
      canvas.height = Math.max(240, Math.round(window.innerHeight * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    const start = performance.now();

    const render = (now: number) => {
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, (now - start) / 1000);
      gl.uniform2f(uMouse, mouseRef.current.x, mouseRef.current.y);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!paused) {
        rafId = requestAnimationFrame(render);
      }
    };

    render(start);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [paused]);

  return (
    <>
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 0 }}
      />
      <button type="button" className="backdrop-toggle" onClick={() => setPaused((p) => !p)}>
        {paused ? <Play size={12} /> : <Pause size={12} />}
        {paused ? '继续极光流动' : '暂停背景动效'}
      </button>
    </>
  );
}

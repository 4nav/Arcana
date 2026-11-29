import { useEffect, useRef } from "react";
import { Game } from "./Game";
import { W, H } from "./constants";

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const game = new Game(canvasRef.current!);
    game.start();
    return () => game.destroy();
  }, []);

  return (
    <div style={{ height: "100%", display: "grid", placeItems: "center" }}>
      <canvas
        ref={canvasRef}
        width={W}
        height={H}
        style={{
          width: "min(100vw, calc(100vh * 16/9))",
          aspectRatio: "16/9",
          imageRendering: "pixelated",
          cursor: "crosshair",
          touchAction: "none",
        }}
      />
    </div>
  );
}

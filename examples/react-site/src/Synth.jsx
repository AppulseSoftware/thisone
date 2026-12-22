import { useEffect, useRef, useState } from "react";
import { play, readWave } from "./sound.js";

const PADS = ["Kick", "Moss", "Tin", "Plum", "Fog", "Gong", "Bee", "Star"];
const KNOBS = ["tone", "decay", "wobble", "echo"];

/** The product, and it works. */
export function Synth() {
  const [knobs, setKnobs] = useState({ tone: 0.55, decay: 0.35, wobble: 0.15, echo: 0.5 });
  const [last, setLast] = useState(null);
  return (
    <div className="synth" role="group" aria-label="Murmel, playable">
      <div className="speaker" aria-hidden="true" />
      <div className="screen">
        <Scope />
        <span className="screen-text">{last === null ? "press a pad" : PADS[last].toLowerCase()}</span>
      </div>
      <div className="knobs">
        {KNOBS.map((name) => (
          <Knob
            key={name}
            name={name}
            value={knobs[name]}
            onChange={(value) => setKnobs((all) => ({ ...all, [name]: value }))}
          />
        ))}
      </div>
      <div className="pads">
        {PADS.map((name, index) => (
          <button
            key={name}
            type="button"
            className="pad"
            aria-label={`Play ${name}`}
            onPointerDown={() => {
              play(index, knobs);
              setLast(index);
            }}
            onKeyDown={(event) => {
              if (event.repeat || (event.key !== "Enter" && event.key !== " ")) return;
              play(index, knobs);
              setLast(index);
            }}
          />
        ))}
      </div>
      <span className="brand" aria-hidden="true">
        murmel
      </span>
    </div>
  );
}

function Knob({ name, value, onChange }) {
  const change = (by, from = value) => onChange(Math.max(0, Math.min(1, from + by)));
  return (
    <div className="knob">
      <div
        className="dial"
        role="slider"
        tabIndex={0}
        aria-label={name}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value * 100)}
        style={{ "--turn": `${value * 270 - 135}deg` }}
        onKeyDown={(event) => {
          const by = { ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05 }[event.key];
          if (!by) return;
          event.preventDefault();
          change(by);
        }}
        onPointerDown={(event) => {
          const { currentTarget: dial, clientX, clientY, pointerId } = event;
          dial.setPointerCapture(pointerId);
          const onMove = (move) => change((clientY - move.clientY + move.clientX - clientX) / 160, value);
          dial.addEventListener("pointermove", onMove);
          dial.addEventListener("lostpointercapture", () => dial.removeEventListener("pointermove", onMove), {
            once: true,
          });
        }}
      />
      <span>{name}</span>
    </div>
  );
}

/** Draws the sound, or a calm wave while it is quiet. */
function Scope() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas.getContext("2d");
    const samples = new Float32Array(1024);
    const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ratio = devicePixelRatio;
    canvas.width = canvas.offsetWidth * ratio;
    canvas.height = canvas.offsetHeight * ratio;
    context.strokeStyle = getComputedStyle(canvas).color;
    context.lineWidth = 3 * ratio;
    context.lineJoin = "round";
    let frame = 0;
    const draw = (time) => {
      const { width, height } = canvas;
      const wave = readWave(samples);
      context.clearRect(0, 0, width, height);
      context.beginPath();
      for (let x = 0; x <= width; x += 2 * ratio) {
        const at = x / width;
        const idle = Math.sin(at * 14 + time / 500) * 0.16 * Math.sin(at * Math.PI);
        const sound = wave ? wave[Math.floor(at * 700)] * 1.3 * Math.sin(at * Math.PI) : 0;
        context.lineTo(x, height / 2 - Math.max(-0.94, Math.min(0.94, idle + sound)) * (height / 2));
      }
      context.stroke();
      if (!isStill) frame = requestAnimationFrame(draw);
    };
    draw(0);
    return () => cancelAnimationFrame(frame);
  }, []);
  return <canvas ref={ref} className="scope" aria-hidden="true" />;
}

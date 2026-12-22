import "@fontsource-variable/schibsted-grotesk";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { PricingCard } from "./PricingCard.jsx";
import { Synth } from "./Synth.jsx";
import "./style.css";

const SPECS = [
  ["Weight", "240 grams"],
  ["Battery", "11 hours, USB-C"],
  ["Voices", "8, all rude"],
  ["Speaker", "3 watts"],
  ["Sync", "Cable or Bluetooth MIDI"],
];

function App() {
  const [bought, setBought] = useState(0);
  const buy = () => setBought((count) => count + 1);
  return (
    <>
      <header>
        <a className="wordmark" href="/">
          murmel
        </a>
        <nav>
          <a href="#specs">Specs</a>
          <span id="clicks" key={bought}>
            Cart {bought}
          </span>
        </nav>
      </header>
      <main>
        <div className="pitch">
          <h1>Small synth. Big trouble.</h1>
          <p>Eight pads, four knobs, and a speaker your neighbours will get to know. Go on, press something.</p>
        </div>
        <div className="stage">
          <Strap />
          <Synth />
        </div>
        <div className="shop">
          <PricingCard plan="Solo" price="$189" contents="One Murmel and its strap" onBuy={buy} />
          <PricingCard plan="Pair" price="$329" contents="Two that play in time" onBuy={buy} />
          <label className="payment">
            Card number
            <input id="card" inputMode="numeric" autoComplete="off" defaultValue="4242 4242 4242 4242" />
          </label>
        </div>
      </main>
      <section id="specs">
        <h2>Fits in a coat pocket. Fills a stairwell.</h2>
        <dl>
          {SPECS.map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="note">Murmel is not a real product. This page is a demo for @appulse/thisone.</p>
      </section>
    </>
  );
}

function Strap() {
  return (
    <svg className="strap" viewBox="0 0 700 420" fill="none" aria-hidden="true">
      <path d="M120 80C-70 110-150 330 0 384c90 32 220 0 320-40" />
    </svg>
  );
}

createRoot(document.getElementById("root")).render(<App />);

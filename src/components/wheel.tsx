"use client";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";
import { MapPin } from "lucide-react";
import { categoryStyle } from "./category-icon";
import { glideTo } from "./motion-provider";
import { pegPush, spinFrames, spinTo, wrap } from "@/lib/spin";

const spinTime = 4400;
// Time to read the winning slice before the wheel opens.
const pause = 500;
// How far a peg tips the pointer, and how far a hand must turn the wheel to throw it.
const tip = 28;
const throwFrom = 10;
// Pixels a hand may slip and still click.
const slip = 5;
const turn = (angle: number) => `rotate(${angle}deg)`;

// A point on the wheel, clockwise from the top. Rounded, so the server and the
// browser write the same numbers.
function point(angle: number, radius: number) {
  const radians = (angle * Math.PI) / 180;
  return [radius * Math.sin(radians), -radius * Math.cos(radians)].map((n) => n.toFixed(2));
}
// The wheel is 100 from the middle to the edge. Names run along the ring, and the
// face inside it opens up at the end.
const ring = 93;
const face = 77;
const baseline = 81.5;
const nameSize = 10.5;
function Slice({
  kind,
  at,
  width,
  arc,
  won,
}: {
  kind: string;
  // Where the middle of the slice is once the wheel stands still.
  at: number;
  width: number;
  arc: string;
  won: boolean;
}) {
  const { Icon, tone, short = kind } = categoryStyle(kind);
  const wedge = (radius: number) =>
    `M0 0L${point(-width / 2, radius)}A${radius} ${radius} 0 0 1 ${point(width / 2, radius)}Z`;
  // A long name gets smaller letters, or only the icon if nobody could read them.
  const room = (width / 180) * Math.PI * baseline - 8;
  const size = Math.min(nameSize, room / (short.length * 0.56));
  // The button ends up on the bottom of the ring, 15 degrees to either side. A name
  // it would cut in half goes away.
  const half = ((short.length * 0.28 * size) / baseline) * (180 / Math.PI);
  const under = Math.abs(wrap(at, 360) - 180) < half + 15;
  const [x, y] = point(width / 2, (ring + 100) / 2);
  return (
    <g className={`wheel-slice tone-${tone} ${won ? "is-won" : ""} ${under ? "is-under" : ""}`}>
      <path className="slice-ring" d={wedge(ring)} />
      <path className="slice-face" d={wedge(face)} />
      {size > 6 && (
        <text fontSize={size.toFixed(1)}>
          <textPath href={`#${arc}`} startOffset="50%">
            {short}
          </textPath>
        </text>
      )}
      <Icon x={-13} y={-69} size={26} />
      <circle className="wheel-peg" cx={x} cy={y} r={2} />
    </g>
  );
}

// Eighteen strokes that fly off the rim, starting next to the pointer.
function Burst({ tone }: { tone: string }) {
  return (
    <svg className={`wheel-burst tone-${tone}`} viewBox="-130 -130 260 260" aria-hidden="true">
      {Array.from({ length: 18 }, (_, i) => {
        const angle = i * 20 + 10;
        const [x1, y1] = point(angle, 105);
        const [x2, y2] = point(angle, 126);
        return (
          <line
            key={i}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            pathLength={1}
            style={{ "--after": Math.min(i, 17 - i) } as CSSProperties}
          />
        );
      })}
    </svg>
  );
}

export function Wheel({
  slices,
  open,
  disabled,
  onDraw,
  onLand,
  children,
}: {
  // The kind of place on each slice.
  slices: string[];
  // Whether the face has opened onto what is inside.
  open: boolean;
  disabled: boolean;
  // Draws a place and says which slice to stop on.
  onDraw: () => number | undefined;
  onLand: () => void;
  children?: ReactNode;
}) {
  const arc = useId();
  const width = 360 / slices.length;
  const [angle, setAngle] = useState(0);
  const [turning, setTurning] = useState(false);
  const [won, setWon] = useState<number>();
  const wheel = useRef<HTMLDivElement>(null);
  const disc = useRef<SVGSVGElement>(null);
  const pointer = useRef<HTMLSpanElement>(null);
  const run = useRef<Animation>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // A hand on the wheel: where it came down, where it is around the middle, how far it
  // has turned the wheel, and its latest speed.
  const hand = useRef<{
    x: number;
    y: number;
    at: number;
    turned: number;
    speed: number;
  } | null>(null);
  const dragged = useRef(false);
  useEffect(
    () => () => {
      run.current?.cancel();
      clearTimeout(timer.current);
    },
    [],
  );

  const spin = (way = 1, from = angle, thrown = false) => {
    if (turning || disabled) return;
    const slice = onDraw();
    if (slice === undefined) return;
    // The answer appears around the wheel. Make room for it before the wheel stops.
    glideTo(wheel.current!, "end");
    const to = spinTo(from, slice, slices.length, Math.random, way);
    setAngle(to);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setWon(slice);
      onLand();
      return;
    }
    setWon(undefined);
    setTurning(true);
    const frames = spinFrames(from, to, slices.length, Math.round(spinTime / 16), thrown);
    run.current = disc.current!.animate(
      frames.wheel.map((at) => ({ transform: turn(at) })),
      spinTime,
    );
    pointer.current!.animate(
      frames.pointer.map((lean) => ({ transform: turn(lean * tip) })),
      spinTime,
    );
    run.current.onfinish = () => {
      setWon(slice);
      timer.current = setTimeout(() => {
        setTurning(false);
        onLand();
      }, pause);
    };
  };

  // Moves the wheel with the hand, without asking React to draw it again.
  const place = (at: number, lean = 0) => {
    disc.current!.style.transform = turn(at);
    pointer.current!.style.transform = turn(lean * tip);
  };
  // Where the hand is around the middle of the wheel, in degrees.
  const bearing = (e: PointerEvent<HTMLDivElement>) => {
    const { left, top, width, height } = e.currentTarget.getBoundingClientRect();
    return (Math.atan2(e.clientY - top - height / 2, e.clientX - left - width / 2) * 180) / Math.PI;
  };
  const hold = (e: PointerEvent<HTMLDivElement>) => {
    dragged.current = false;
    if (turning || disabled || !e.isPrimary || e.button) return;
    if ((e.target as Element).closest("button")) return;
    const { clientX: x, clientY: y } = e;
    hand.current = { x, y, at: bearing(e), turned: 0, speed: 0 };
  };
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    if (!hand.current || !e.buttons) return;
    const { x, y } = hand.current;
    if (!dragged.current) {
      if (Math.hypot(e.clientX - x, e.clientY - y) < slip) return;
      dragged.current = true;
      // From here on the hand may leave the wheel. Sooner, and the photo could not
      // be clicked.
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const at = bearing(e);
    // The short way round, when the hand crosses from 180 to -180 degrees. Close to
    // the middle a small move is a big turn, so the wheel takes no more than it can.
    const step = Math.max(-30, Math.min(30, wrap(at - hand.current.at + 180, 360) - 180));
    const turned = hand.current.turned + step;
    // Smoothed, so a finger that slips back as it lifts does not change the way.
    const speed = hand.current.speed * 0.7 + step;
    const way = Math.sign(speed) || 1;
    hand.current = { x, y, at, turned, speed };
    place(angle + turned, -way * pegPush(angle + turned, slices.length, way));
  };
  const letGo = (thrown: boolean) => {
    if (!hand.current) return;
    const { turned, speed } = hand.current;
    hand.current = null;
    place(angle);
    if (thrown && Math.abs(turned) >= throwFrom) spin(Math.sign(speed) || 1, angle + turned, true);
    else
      disc.current!.animate(
        { transform: [turn(angle + turned), turn(angle)] },
        { duration: 250, easing: "ease-out" },
      );
  };

  return (
    <div
      ref={wheel}
      className={`wheel ${open ? "is-open" : ""}`}
      onPointerDown={hold}
      onPointerMove={drag}
      onPointerUp={() => letGo(true)}
      onPointerCancel={() => letGo(false)}
      // Dragging across the photo turns the wheel. It neither moves the picture nor
      // opens its page.
      onDragStart={(e) => e.preventDefault()}
      onClickCapture={(e) => dragged.current && e.preventDefault()}
    >
      <svg
        ref={disc}
        className="wheel-disc"
        viewBox="-100 -100 200 200"
        style={{ transform: turn(angle) }}
        aria-hidden="true"
      >
        <path
          id={arc}
          d={`M-${baseline} 0A${baseline} ${baseline} 0 0 1 ${baseline} 0`}
          fill="none"
        />
        <circle className="wheel-rim" r={100} />
        {slices.map((kind, i) => (
          <g key={i} transform={`rotate(${i * width})`}>
            <Slice kind={kind} at={i * width + angle} width={width} arc={arc} won={i === won} />
          </g>
        ))}
      </svg>
      {won !== undefined && <Burst tone={categoryStyle(slices[won]).tone} />}
      {children}
      <span ref={pointer} className="wheel-pointer" aria-hidden="true">
        <MapPin />
      </span>
      {/* Not disabled while it turns, which would drop the keyboard focus. */}
      <button
        className="wheel-button"
        onClick={() => spin()}
        disabled={disabled}
        aria-disabled={turning}
        aria-label={turning ? "Spinning" : open ? "Spin again" : "Spin the wheel"}
      >
        {open ? "Again" : "Spin"}
      </button>
    </div>
  );
}

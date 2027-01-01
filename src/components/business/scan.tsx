"use client";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Camera, CircleAlert, CircleCheck, Undo2 } from "lucide-react";
import { send, type Reply } from "@/lib/api";
import { dayText, moneyText, peopleText, whenText } from "@/lib/booking";
import { explain } from "@/lib/business";
import { offline } from "@/lib/sign-in";
import { passText, readCode, type ScannedTicket } from "@/lib/ticket";
import { Button } from "@/components/ui/button";
import "@/components/booking.css";

const notOurs = "This isn’t a LetsGoo ticket.";
export function Scan({ code }: { code: string }) {
  const [filming, setFilming] = useState(false);
  const [typed, setTyped] = useState("");
  const [ticket, setTicket] = useState<ScannedTicket | null>(null);
  const [welcomed, setWelcomed] = useState("");
  // Opened from a ticket's own page, or from the list of bookings.
  const given = readCode(code);
  const [problem, setProblem] = useState(code && !given ? notOurs : "");
  const [busy, setBusy] = useState(!!given);
  useEffect(() => {
    if (!given) return;
    let active = true;
    send<ScannedTicket>("GET", `/business/tickets/${given}`)
      .then(
        ({ data, error }) => {
          if (!active) return;
          if (error) setProblem(explain(error));
          else setTicket(data);
        },
        () => active && setProblem(offline),
      )
      .finally(() => active && setBusy(false));
    return () => {
      active = false;
    };
  }, [given]);

  async function ask(request: Promise<Reply<ScannedTicket>>) {
    setBusy(true);
    setProblem("");
    try {
      const { data, error } = await request;
      if (error) setProblem(explain(error));
      else setTicket(data);
      return data;
    } catch {
      setProblem(offline);
      return null;
    } finally {
      setBusy(false);
    }
  }
  const look = (wanted: string) => {
    setTicket(null);
    setWelcomed("");
    return ask(send("GET", `/business/tickets/${wanted}`));
  };
  function check(text: string) {
    const found = readCode(text);
    // A poster or a menu in view does not stop the camera.
    if (!found) return setProblem(notOurs);
    setFilming(false);
    setTyped("");
    void look(found);
  }

  async function enter(people: number) {
    const path = `/business/tickets/${ticket!.code}/enter` as const;
    const body = ticket!.kind === "pass" ? { people } : {};
    if (await ask(send("POST", path, body)))
      setWelcomed(`Welcome in: ${peopleText(ticket!.people ?? people)}.`);
    // Someone else may have used it meanwhile. The reason stays on screen.
  }
  return (
    <>
      <section className="desk-panel scan-panel">
        {filming ? (
          <Film onRead={check} onClose={() => setFilming(false)} />
        ) : (
          <Button
            onClick={() => {
              setProblem("");
              setFilming(true);
            }}
          >
            <Camera size={19} aria-hidden="true" />{" "}
            {ticket ? "Scan the next ticket" : "Scan with the camera"}
          </Button>
        )}
        <form
          className="scan-code"
          onSubmit={(e) => {
            e.preventDefault();
            check(typed);
          }}
        >
          <label>
            Or type the code
            <input
              required
              maxLength={200}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
          </label>
          <Button variant="outline" disabled={busy}>
            Check
          </Button>
        </form>
      </section>
      <div aria-live="assertive">
        {problem && (
          <p className="scan-result is-bad">
            <CircleAlert size={24} aria-hidden="true" /> {problem}
          </p>
        )}
        {welcomed && (
          <p className="scan-result is-good">
            <CircleCheck size={24} aria-hidden="true" /> {welcomed}
          </p>
        )}
        {busy && !ticket && <p role="status">Checking…</p>}
      </div>
      {ticket && (
        <Result
          key={ticket.code}
          ticket={ticket}
          busy={busy}
          done={!!welcomed}
          onEnter={enter}
          onActivate={async () => {
            setBusy(true);
            const { error } = await send("POST", `/business/passes/${ticket.id}/activate`).catch(
              () => ({
                error: { code: "offline", message: offline },
              }),
            );
            await look(ticket.code);
            if (error) setProblem(explain(error));
          }}
          onUndo={async () => {
            if (await ask(send("DELETE", `/business/tickets/${ticket.code}/enter`)))
              setWelcomed("");
          }}
        />
      )}
    </>
  );
}

function Result({
  ticket,
  busy,
  done,
  onEnter,
  onActivate,
  onUndo,
}: {
  ticket: ScannedTicket;
  busy: boolean;
  // They have just come in, so nothing is left to do.
  done: boolean;
  onEnter: (people: number) => Promise<void>;
  onActivate: () => Promise<void>;
  onUndo: () => Promise<void>;
}) {
  const [people, setPeople] = useState("1");
  const { state, kind, entered } = ticket;
  const [last] = entered;
  const warnings = {
    ready: "",
    waiting: "Not paid yet.",
    early: ticket.when && `This booking is for ${dayText(ticket.when.date)}.`,
    used: kind === "pass" ? "Every entry has been used." : last && `Already used at ${last.time}.`,
    over: kind === "pass" ? "This pass has expired." : "This booking is over.",
    cancelled: "Cancelled.",
  };
  return (
    <section className="desk-panel scan-ticket" aria-label={`Ticket ${ticket.code}`}>
      {!done &&
        (state === "ready" ? (
          <p className="scan-result is-good">
            <CircleCheck size={24} aria-hidden="true" /> This ticket is valid.
          </p>
        ) : (
          <p className="scan-result is-bad">
            <CircleAlert size={24} aria-hidden="true" /> {warnings[state]}
          </p>
        ))}
      <h2>{ticket.name || "Deleted account"}</h2>
      <p>
        <strong>{ticket.title}</strong> · {ticket.place.name}
      </p>
      <p>
        {ticket.when
          ? `${whenText(ticket.when)} · ${peopleText(ticket.people!)}`
          : passText(ticket)}
      </p>
      {ticket.note && <p className="desk-quote">{ticket.note}</p>}
      {ticket.phone && (
        <p>
          <a href={`tel:${ticket.phone}`}>{ticket.phone}</a>
        </p>
      )}
      {kind === "pass" && last && (
        <p>
          Last came in on {dayText(last.date, "short")} at {last.time}, {peopleText(last.people)}.
        </p>
      )}
      {!done && kind === "booking" && ["ready", "early"].includes(state) && ticket.price > 0 && (
        <p className="scan-price">To take now: {moneyText(ticket.price)}</p>
      )}
      <div className="actions">
        {!done && state === "ready" && (
          <>
            {kind === "pass" && ticket.left !== null && (
              <label className="scan-people">
                People
                <input
                  type="number"
                  min={1}
                  max={ticket.left}
                  value={people}
                  onChange={(e) => setPeople(e.target.value)}
                />
              </label>
            )}
            <Button
              disabled={busy || !(Number(people) >= 1)}
              onClick={() => void onEnter(Number(people))}
            >
              {busy
                ? "Checking…"
                : kind === "booking"
                  ? `Let ${peopleText(ticket.people!)} in`
                  : "Let them in"}
            </Button>
          </>
        )}
        {state === "waiting" && (
          <Button disabled={busy} onClick={() => void onActivate()}>
            {ticket.price ? `They paid ${moneyText(ticket.price)}: start it` : "Start this pass"}
          </Button>
        )}
        {ticket.canUndo && (
          <Button variant="outline" disabled={busy} onClick={() => void onUndo()}>
            <Undo2 size={17} aria-hidden="true" /> Undo the last entry
          </Button>
        )}
      </div>
    </section>
  );
}

function Film({ onRead, onClose }: { onRead: (text: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState("");
  const read = useEffectEvent(onRead);
  useEffect(() => {
    let closed = false;
    let stop = () => {};
    async function open() {
      // Browsers only offer the camera on secure pages.
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("unavailable");
      const { QRCanvas, frameLoop, rearCamera } = await import("qr/dom.js");
      if (closed) return;
      const camera = await rearCamera(video.current!);
      if (closed) return camera.stop();
      const canvas = new QRCanvas();
      let reading = false;
      const cancel = frameLoop(async () => {
        if (reading) return;
        reading = true;
        // A frame without a readable code is normal.
        const text = await camera.readFrame(canvas).catch(() => undefined);
        reading = false;
        if (!closed && typeof text === "string" && text) read(text);
      });
      stop = () => {
        cancel();
        camera.stop();
      };
    }
    open().catch((error) => {
      if (closed) return;
      setProblem(
        error?.name === "NotAllowedError"
          ? "Your browser blocks the camera. Allow it for this site, or type the code."
          : "We couldn’t open a camera here. Type the code instead.",
      );
    });
    return () => {
      closed = true;
      stop();
    };
  }, []);
  return (
    <div className="film">
      {problem ? (
        <p role="alert">{problem}</p>
      ) : (
        <>
          <video ref={video} autoPlay muted playsInline aria-label="Camera" />
          <p>Point the camera at the QR code.</p>
        </>
      )}
      <Button variant="outline" onClick={onClose}>
        Close the camera
      </Button>
    </div>
  );
}

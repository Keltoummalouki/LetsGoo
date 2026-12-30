"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import {
  Baby,
  Bus,
  Car,
  Check,
  Clapperboard,
  Coffee,
  Dumbbell,
  Gamepad2,
  Heart,
  House,
  Info,
  PartyPopper,
  Search,
  Ticket,
  User,
  Users,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import { useCatalog, useCatalogData } from "./catalog-provider";
import { CityField, useStartCity } from "./city-field";
import { LoadProblem } from "./loading-skeleton";
import { jumpTo } from "./motion-provider";
import { CardSkeletons, PlaceCard } from "./place-card";
import {
  completePlan,
  maxAge,
  maxBudget,
  planHref,
  readAnswers,
  suggest,
  type Answers,
  type Group,
  type Mood,
  type Plan,
} from "@/lib/plan";

type Option<T extends string> = { value: T; label: string; Icon: LucideIcon };
const groupOptions: Option<Group>[] = [
  { value: "Solo", label: "Just me", Icon: User },
  { value: "Couple", label: "With my partner", Icon: Heart },
  { value: "Friends", label: "With friends", Icon: Users },
  { value: "Family", label: "With family", Icon: House },
];
const kidsOptions: Option<"yes" | "no">[] = [
  { value: "yes", label: "Yes, with kids", Icon: Baby },
  { value: "no", label: "No, adults only", Icon: Users },
];
const moodOptions: Option<Mood>[] = [
  { value: "play", label: "Games & fun", Icon: Gamepad2 },
  { value: "train", label: "Sports", Icon: Dumbbell },
  { value: "eat", label: "Food", Icon: Utensils },
  { value: "chill", label: "Coffee & chill", Icon: Coffee },
  { value: "watch", label: "Movies & shows", Icon: Clapperboard },
];
const rideOptions: Option<"yes" | "no">[] = [
  { value: "yes", label: "Yes, car or motorbike", Icon: Car },
  { value: "no", label: "No, tram, bus or taxi", Icon: Bus },
];
const yesNo = (value?: boolean) =>
  value === undefined ? undefined : value ? "yes" : "no";

function Tile({
  label,
  Icon,
  ...input
}: Omit<Option<string>, "value"> & ComponentProps<"input">) {
  return (
    <label className="choice">
      <input {...input} />
      <Icon size={22} aria-hidden="true" />
      <span>{label}</span>
    </label>
  );
}
function Choice<T extends string>({
  legend,
  name,
  options,
  chosen,
  onChoose,
}: {
  legend: string;
  name: string;
  options: Option<T>[];
  chosen?: T;
  onChoose?: (value: T) => void;
}) {
  return (
    <fieldset className={`choice-group of-${options.length}`}>
      <legend>{legend}</legend>
      {options.map((option) => (
        <Tile
          key={option.value}
          {...option}
          type="radio"
          name={name}
          defaultChecked={option.value === chosen}
          onChange={() => onChoose?.(option.value)}
          required
        />
      ))}
    </fieldset>
  );
}

// "Required" on a checkbox means that very box, so the rule is set by hand.
function requireOne(group: HTMLFieldSetElement) {
  group
    .querySelector("input")
    ?.setCustomValidity(group.querySelector(":checked") ? "" : "Pick at least one.");
}
function MoodChoice({ chosen }: { chosen: Mood[] }) {
  const group = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (group.current) requireOne(group.current);
  }, []);
  return (
    <fieldset
      ref={group}
      className={`choice-group of-${moodOptions.length}`}
      onChange={(e) => requireOne(e.currentTarget)}
    >
      <legend>
        What do you feel like? <small>Pick as many as you like.</small>
      </legend>
      {moodOptions.map((option) => (
        <Tile
          key={option.value}
          {...option}
          type="checkbox"
          name="mood"
          defaultChecked={chosen.includes(option.value)}
        />
      ))}
    </fieldset>
  );
}

function BudgetField({ chosen }: { chosen?: number }) {
  const [free, setFree] = useState(chosen === 0);
  return (
    <div className="field">
      <label htmlFor="budget">Budget per person (MAD)</label>
      <div className="budget">
        {/* Shares the budget's name and comes first, so when ticked it wins. */}
        <Tile
          label="Free only"
          Icon={Ticket}
          type="checkbox"
          name="budget"
          value="0"
          defaultChecked={free}
          onChange={(e) => setFree(e.currentTarget.checked)}
          aria-describedby="budget-hint"
        />
        <input
          id="budget"
          type="number"
          name="budget"
          inputMode="numeric"
          min={0}
          max={maxBudget}
          step={1}
          defaultValue={chosen || undefined}
          placeholder="150"
          aria-describedby="budget-hint"
          disabled={free}
          required
        />
      </div>
      <small id="budget-hint">
        {free ? "Only places that are free to enter." : "The most you’d like to spend."}
      </small>
    </div>
  );
}

// The fields carry the names used in the address, so the form also works
// for someone who submits it before the scripts have loaded.
function PlanForm({
  answers,
  onDone,
}: {
  answers: Answers;
  onDone: (plan: Plan) => void;
}) {
  const [group, setGroup] = useState(answers.group);
  const start = useStartCity();
  const [city, setCity] = useState(answers.city);
  return (
    <>
      <h1>What suits you today?</h1>
      <p className="page-intro">
        Answer a few questions and we’ll pick the three places that fit best.
      </p>
      <form
        className="plan-form"
        action="/plan"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const plan = completePlan(
            readAnswers({
              get: (name) => data.get(name)?.toString() ?? null,
              getAll: (name) => data.getAll(name).map(String),
            }),
          );
          if (plan) onDone(plan);
        }}
      >
        <CityField value={city || start} onChange={setCity} />
        <Choice
          legend="Who’s going?"
          name="group"
          options={groupOptions}
          chosen={answers.group}
          onChoose={setGroup}
        />
        {group === "Family" && (
          <Choice
            legend="Are any kids coming?"
            name="kids"
            options={kidsOptions}
            chosen={yesNo(answers.kids)}
          />
        )}
        <MoodChoice chosen={answers.moods} />
        <div className="plan-numbers">
          <label className="field">
            <span>
              {group === "Solo" ? "Your age" : "Average age of the group"} (optional)
            </span>
            <input
              type="number"
              name="age"
              inputMode="numeric"
              min={1}
              max={maxAge}
              step={1}
              defaultValue={answers.age}
              placeholder="25"
              aria-describedby="age-hint"
            />
            <small id="age-hint">Helps us choose between lively and calm places.</small>
          </label>
          <BudgetField chosen={answers.budget} />
        </div>
        <Choice
          legend="Do you have your own transport?"
          name="motorized"
          options={rideOptions}
          chosen={yesNo(answers.motorized)}
        />
        <button className="button button-primary" type="submit">
          Show my 3 places
        </button>
      </form>
      <p className="plan-other">
        Rather not choose?{" "}
        <Link className="text-link" href="/spin">
          Spin the wheel
        </Link>
      </p>
    </>
  );
}

function PlanResults({ plan, arrived }: { plan: Plan; arrived: boolean }) {
  const { demo } = useCatalog();
  const { data, loading, failed, retry } = useCatalogData("candidates", (catalog) =>
    catalog.candidates(),
  );
  const heading = useRef<HTMLHeadingElement>(null);
  // The form was long, so start again from the top of the results.
  useEffect(() => {
    if (!arrived || !heading.current) return;
    heading.current.focus({ preventScroll: true });
    jumpTo(heading.current);
  }, [arrived]);
  const found = data ? suggest(plan, data) : [];
  const waiting = loading && !data;
  const summary: ReactNode[] = [
    plan.city,
    groupOptions.find(({ value }) => value === plan.group)!.label,
    plan.group === "Family" && (plan.kids ? "Kids coming" : "Adults only"),
    ...moodOptions.filter(({ value }) => plan.moods.includes(value)).map(({ label }) => label),
    plan.age !== undefined && `${plan.group === "Solo" ? "Age" : "Average age"} ${plan.age}`,
    plan.budget === 0 ? "Free only" : `Up to ${plan.budget} MAD each`,
    plan.motorized ? "Own transport" : "No car",
  ].filter(Boolean);
  return (
    <>
      <h1 ref={heading} tabIndex={-1}>
        {waiting || failed || found.length === 3
          ? "Your 3 best options"
          : found.length
            ? `Your best ${found.length === 1 ? "option" : `${found.length} options`}`
            : "Nothing fits just yet"}
      </h1>
      <ul className="tags" aria-label="Your answers">
        {summary.map((text, i) => (
          <li key={i}>{text}</li>
        ))}
      </ul>
      <p className="actions">
        <Link className="button button-outline" href={planHref(plan, true)}>
          Change my answers
        </Link>
      </p>
      {demo && (
        <p className="demo-banner">
          You’re exploring the sample catalog. Places, prices, and photos are
          illustrative, not verified venue information.
        </p>
      )}
      {failed ? (
        <LoadProblem what="your options" onRetry={retry} />
      ) : waiting ? (
        <div className="place-grid plan-results" role="status" aria-label="Finding your options">
          <CardSkeletons count={3} />
        </div>
      ) : found.length ? (
        <>
          <ol className="place-grid plan-results">
            {found.map(({ place, reasons }) => (
              <li key={place.id}>
                <PlaceCard place={place} eager />
                <ul className="reasons">
                  {reasons.map(({ good, text }) => (
                    <li key={text} className={good ? "is-good" : undefined}>
                      {good ? (
                        <Check size={17} aria-hidden="true" />
                      ) : (
                        <Info size={17} aria-hidden="true" />
                      )}
                      {text}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          <p className="muted plan-note">
            {plan.age !== undefined &&
              "Venues don’t tell us an age range, so age only helps us choose between lively and calm places. "}
            Check the place’s page for prices and hours
            before you go.
          </p>
        </>
      ) : (
        <div className="empty-state">
          <Search size={32} aria-hidden="true" />
          <h2>No place matches all of that.</h2>
          <p>A little more budget usually opens up more places.</p>
        </div>
      )}
      <div className="plan-spin">
        <PartyPopper size={24} aria-hidden="true" />
        <p>Still can’t choose?</p>
        <Link className="button button-outline" href="/spin">
          Spin the wheel
        </Link>
      </div>
    </>
  );
}

export function PlanView() {
  const params = useSearchParams();
  const [arrived, setArrived] = useState(false);
  const answers = readAnswers(params);
  const plan = completePlan(answers);
  if (plan && !params.get("edit"))
    return <PlanResults key="results" plan={plan} arrived={arrived} />;
  return (
    <PlanForm
      // Starting over from a link clears the fields.
      key={params.toString()}
      answers={answers}
      onDone={(next) => {
        setArrived(true);
        // Going back finds the form as it was sent.
        window.history.replaceState(null, "", planHref(next, true));
        window.history.pushState(null, "", planHref(next));
      }}
    />
  );
}

import assert from "node:assert/strict";
import test from "node:test";
import { localCatalog } from "../src/lib/catalog.ts";
import { completePlan, planHref, readAnswers, suggest } from "../src/lib/plan.ts";
import { pickRandom, spinTo, wheelSlices } from "../src/lib/spin.ts";

const everyone = ["Solo", "Couple", "Friends", "Family"];
const place = (id, more = {}) => ({
  id, name: id, city: "Casablanca", category: "Outdoors", activities: "Bowling", price: 50, rating: null,
  review_count: 0, audience: everyone, kid_friendly: true, franchise: null,
  transport: "Tramway · Line: T1 · Station: Marché Central", parking: "Parking unconfirmed",
  ...more,
});
const friends = { city: "", group: "Friends", kids: false, age: 35, budget: 100, motorized: false, moods: ["play"] };
const ids = (plan, places) => suggest({ ...friends, ...plan }, places).map((s) => s.place.id);
const read = (query) => completePlan(readAnswers(new URLSearchParams(query)));

test("a plan survives the trip through the URL", () => {
  for (const plan of [
    friends,
    { ...friends, group: "Family", kids: true, budget: 0, motorized: true, moods: ["eat", "watch"], city: "Rabat" },
    { ...friends, age: undefined },
  ])
    assert.deepEqual(read(planHref(plan).split("?")[1]), plan);
});
test("missing or impossible answers leave the plan incomplete", () => {
  const good = "group=Friends&age=30&budget=100&motorized=no&mood=eat";
  assert.ok(read(good));
  for (const [from, to] of [
    ["Friends", "Family"], ["Friends", "Pets"],
    ["budget=100", "budget=-5"], ["budget=100", "budget="], ["motorized=no", ""], ["mood=eat", "mood=nap"],
  ])
    assert.equal(read(good.replace(from, to)), null, to);
});
test("the age is optional, and an impossible one is ignored", () => {
  for (const age of ["", "&age=", "&age=0", "&age=abc"])
    assert.equal(read(`group=Friends&budget=100&motorized=no&mood=eat${age}`)?.age, undefined, age);
  assert.deepEqual(ids({ age: undefined }, [place("adults", { kid_friendly: false })]), ["adults"]);
});
test("ticking free wins over an amount left in the budget field", () => {
  assert.equal(read("group=Friends&budget=0&budget=150&motorized=no&mood=eat").budget, 0);
});
test("company, children and budget are never bent", () => {
  const places = [
    place("fits"),
    place("costly", { price: 101 }),
    place("couples", { audience: ["Couple"] }),
    place("adults", { kid_friendly: false }),
    place("away", { city: "Rabat" }),
  ];
  assert.deepEqual(ids({ city: "Casablanca" }, places), ["adults", "fits"]);
  assert.deepEqual(ids({ city: "Rabat" }, places), ["away"]);
  assert.deepEqual(ids({ group: "Family", kids: true, city: "Casablanca" }, places), ["fits"]);
  assert.deepEqual(ids({ age: 9, city: "Casablanca" }, places), ["fits"]);
});
test("unconfirmed prices rank below confirmed ones, and never count as free", () => {
  const places = [place("a-unknown", { price: null }), place("b-known"), place("c-free", { price: 0 })];
  assert.deepEqual(ids({}, places), ["b-known", "c-free", "a-unknown"]);
  assert.deepEqual(ids({ budget: 0 }, places), ["c-free"]);
});
test("what people want to do comes first, and fill-ins say they are not it", () => {
  const places = [
    place("museum", { activities: "Art exhibitions" }),
    place("food", { activities: "Street food" }),
    place("far", { activities: "Restaurants", transport: "Best reached by car or taxi." }),
  ];
  const found = suggest({ ...friends, moods: ["eat"] }, places);
  assert.deepEqual(found.map((s) => [s.place.id, s.fitsMood]), [["food", true], ["far", true], ["museum", false]]);
  assert.deepEqual(found[2].reasons[0], { good: false, text: "Not quite what you feel like" });
});
test("several moods each get a place before one mood gets two", () => {
  const places = [
    place("a-bowling"), place("b-bowling"), place("c-bowling"),
    place("films", { activities: "Films", transport: "Best reached by car or taxi." }),
    place("cafe", { activities: "Coffee, Bookshop", price: null }),
  ];
  assert.deepEqual(ids({}, places), ["a-bowling", "b-bowling", "c-bowling"]);
  assert.deepEqual(ids({ moods: ["play", "watch"] }, places), ["a-bowling", "films", "b-bowling"]);
  assert.deepEqual(new Set(ids({ moods: ["play", "chill", "watch"] }, places)), new Set(["a-bowling", "cafe", "films"]));
});
test("chilling and watching are read from the activities", () => {
  const fits = (mood, activities) =>
    suggest({ ...friends, moods: [mood] }, [place("x", { activities })])[0].fitsMood;
  for (const name of ["Coffee", "Café terrace", "Ocean views", "Garden"]) assert.ok(fits("chill", name), name);
  for (const name of ["IMAX films", "Comedy shows", "Theatre", "Live events"]) assert.ok(fits("watch", name), name);
  assert.equal(fits("chill", "Bowling"), false);
  assert.equal(fits("watch", "Show-jumping events"), false);
});
test("without a car, places on a line win; with one, distance does not matter", () => {
  const places = [
    place("a-far", { transport: "Best reached by car or taxi." }),
    place("b-tram"),
    place("c-walk", { transport: "Nearest tram stop: Riviera (line T2), about 1.8 km away in a straight line." }),
  ];
  assert.deepEqual(ids({}, places), ["b-tram", "c-walk", "a-far"]);
  assert.equal(ids({ motorized: true }, places)[0], "a-far");
  const [tram] = suggest(friends, [places[1]]);
  assert.ok(tram.reasons.some((r) => r.good && r.text === "Tramway · T1 · Marché Central"));
});
test("age moves lively and calm places", () => {
  const places = [
    place("jump", { activities: "Trampoline session, Skatepark" }),
    place("petanque", { activities: "Pétanque, Skatepark, Garden" }),
  ];
  assert.equal(ids({ age: 20 }, places)[0], "jump");
  assert.equal(ids({ age: 65 }, places)[0], "petanque");
});
test("playgrounds count as play for children only, and malls are not free fun", () => {
  const swings = place("swings", { activities: "Playgrounds" });
  const fits = (plan) => suggest({ ...friends, ...plan }, [swings])[0].fitsMood;
  assert.equal(fits({}), false);
  assert.equal(fits({ group: "Family", kids: true }), true);
  const [mall] = suggest(friends, [place("mall", { category: "Shopping & leisure", price: 0 })]);
  assert.ok(mall.reasons.some((r) => r.text === "Free to enter; activities cost extra"));
});
test("one chain takes one spot, and at most three places come back", () => {
  const chain = { franchise: "yasmine" };
  const places = [place("a", chain), place("b", chain), place("c"), place("d"), place("e")];
  assert.deepEqual(ids({}, places), ["a", "c", "d"]);
});
test("candidates carry what planning needs, without drafts", async () => {
  const row = { ...place("a"), slug: "a", published: true, visit: { franchise: " Kojump " } };
  const found = await localCatalog([row, { ...row, id: "draft", published: false }]).candidates();
  assert.deepEqual(found.map((p) => [p.id, p.franchise, p.parking]), [["a", "kojump", "Parking unconfirmed"]]);
});
test("a spin can land on any place but the last one", () => {
  const places = ["a", "b", "c"].map((id) => ({ id }));
  const seen = (previous) =>
    [0, 0.4, 0.99].map((n) => pickRandom(places, previous, () => n).id);
  assert.deepEqual(seen(), ["a", "b", "c"]);
  assert.deepEqual(new Set(seen("b")), new Set(["a", "c"]));
  assert.equal(pickRandom([{ id: "a" }], "a").id, "a");
  assert.equal(pickRandom([]), undefined);
});
test("the wheel turns forward and stops on the chosen slice", () => {
  assert.equal(wheelSlices(["a", "b"]).length, 6);
  assert.deepEqual(wheelSlices([]), []);
  let angle = 0;
  for (const slices of [6, 7, 12])
    for (let slice = 0; slice < slices; slice++)
      for (const n of [0, 0.5, 0.999]) {
        const next = spinTo(angle, slice, slices, () => n);
        assert.ok(next - angle >= 1800 && next - angle < 2160);
        angle = next;
        const underPointer = Math.round((((-angle % 360) + 360) % 360) / (360 / slices)) % slices;
        assert.equal(underPointer, slice);
      }
});

"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Search } from "lucide-react";
import { AreaSelect } from "./area-select";
import { Sparks } from "./sparks";
import { exploreHref } from "@/lib/discovery";

export function HomeHero() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [where, setWhere] = useState({ city: "", area: "" });
  return (
    <section className="hero" aria-labelledby="hero-heading">
      <div className="hero-photo">
        <Image
          src="/images/hassan-ii-mosque.webp"
          width={2200}
          height={1461}
          sizes="(min-width: 1440px) 780px, (min-width: 768px) 60vw, 400px"
          preload
          fetchPriority="high"
          alt="The Hassan II Mosque and its minaret under a blue sky in Casablanca"
        />
      </div>
      <div className="hero-inner">
        <h1 id="hero-heading">
          Make today
          <br />a good <span className="hero-story">story.</span>
          <Sparks />
        </h1>
        <p className="hero-lead">
          Find places, activities and deals around you.
        </p>
        <p className="hero-tag">
          <span>Less searching. More exploring.</span>
          <Sparks />
        </p>
        <form
          className="hero-search"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            router.push(exploreHref({ q: q.trim(), ...where }));
          }}
        >
          <Search size={24} aria-hidden="true" />
          <input
            type="search"
            enterKeyHint="search"
            aria-label="Search places and activities"
            placeholder="What do you feel like doing?"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <AreaSelect value={where} onChange={setWhere} className="hero-area" />
          <button type="submit" aria-label="Search">
            <Search size={20} aria-hidden="true" />
            <span>Search</span>
          </button>
        </form>
      </div>
    </section>
  );
}

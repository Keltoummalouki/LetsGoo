---
name: LetsGoo
description: Bright, friendly Casablanca discovery, designed for phones first.
colors:
  foreground: "#0e1016"
  background: "#ffffff"
  primary: "#0e1016"
  orange: "#ff5412"
  orange-ink: "#cc3d00"
  lime: "#defb72"
  muted: "#f5f5f8"
  muted-foreground: "#565b68"
  border: "#e6e7ed"
  ring: "#1668f0"
typography:
  fontFamily: "Figtree, sans-serif"
  display: "850, clamp(34px, 10.4vw, 46px) on phones, clamp(50px, 5.1vw, 70px) from 768px"
  headline: "800, 23px on phones, 30px from 768px"
  title: "700, 16px on phones, 19px from 768px"
  body: "400, 16px"
---

# Design System: LetsGoo

White pages, black type, one hot orange and a lime accent, with photography carrying the color. The reference is the mobile and desktop mockup supplied by the owner in December 2026.

## Where things live

- `src/app/globals.css`: tokens, header, phone tab bar, buttons, forms, place details, shared admin styles.
- `src/app/home.css`: hero, category tiles, place cards, deals, explore page.
- `src/components/category-icon.tsx`: icon and color for each category.
- `src/lib/discovery.ts`: filtering, popularity order, offer badges and explore links.

## Color

- **Orange** is for the logo, sparks and icons. Text links use the darker **orange-ink**, which passes AA contrast on white.
- **Lime** marks the tagline and the deals panel. Always pair it with black text.
- **Black** fills primary buttons and selected chips. The hero search button is the one orange button.
- Each category has a pale tint and a matching icon color, set by the `tone-*` classes.
- Keyboard focus is a blue outline, distinct from every selected state.

## Layout

Base styles target phones; `min-width` queries add to them at 640, 768 and 1024px. Content is at most 1280px wide.

- **Phones:** tab bar at the bottom, horizontally scrolling cards on the home page, a two-column grid on Explore.
- **768px and up:** sticky header navigation replaces the tab bar, tiles become filled panels, cards gain borders.

Touch targets are at least 44px. Text inputs are 16px so iOS does not zoom.

## Components

- **Place card:** the whole card opens the place; the heart is a separate button. The rating badge appears only when a place has reviews.
- **Deal card:** the percentage comes from the offer title. Offers without one show "Offer". With no live offers, the home page shows places with free entry instead.
- **Explore filters** are stored in the URL, so results can be shared and the back button works.

## Content rules

- Never invent ratings, visitor counts or offers to fill space.
- Label sample places and photos as samples.
- Keep price and neighborhood visible on every card.
- Respect reduced-motion settings. The footer has a motion switch.

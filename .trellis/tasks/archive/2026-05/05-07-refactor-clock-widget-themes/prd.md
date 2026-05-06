# brainstorm: Refactor Clock Widget Themes

## Goal
The user wants to redesign and replace the current "机械表盘" (Analog) and "流光数字" (Wide/Glow) themes for the ClockWidget. The new Analog clock must have visible numbers so the time is easy to read, and its grid footprint needs to be correct. The new Digital clock should replace the current "ugly" glow theme with something much better looking and non-minimalist.

## What I already know
- The user feels the current Analog clock (`variant === 'analog'`) is unreadable because it lacks numbers.
- The user thinks the current Analog clock size/grid occupation might be incorrect (currently hardcoded as `max-w-[180px] max-h-[180px]` inside a 2x2 grid which translates to roughly 140-160px depending on the grid cell size).
- The user finds the current "流光数字" (`variant === 'wide'`, a 4x2 widget) "very ugly" and wants a better looking, non-minimalist theme.
- The current tech stack is React, Tailwind CSS 4, Lucide React, Day.js.

## Requirements

* Completely rewrite the `analog` variant of `ClockWidget.tsx` using a "Modern Bauhaus" style: clean circular face, bold numbers only at 12, 3, 6, and 9, and refined minimal tick marks. Ensure it correctly occupies the 2x2 grid cell and is clearly readable.
* Completely rewrite the `wide` variant of `ClockWidget.tsx` using a "Neon Glassmorphism" style: high-quality blurred glass background, vibrant glowing edge borders, and sharp, bright typography (e.g. Fira Code/inter). It should look modern, aesthetic, and far from "ugly minimal".
* Ensure the new themes correctly adapt to both light and dark modes or are mode-agnostic.

## Acceptance Criteria

* [ ] The `analog` (Bauhaus) clock variant has numbers at 12, 3, 6, 9 and readable hands.
* [ ] The `analog` clock variant fits seamlessly into the 2x2 layout constraints.
* [ ] The `wide` (Neon Glass) clock variant has an aesthetic glowing edge and glass background.
* [ ] Both themes look polished and professional in the workspace.

## Definition of Done

* `ClockWidget.tsx` and related menus updated.
* Code passes lint / build tests.
* Visually tested across theme (dark/light) states.

## Technical Notes

* Replace the fixed `max-w-[180px] max-h-[180px]` constraint with responsive sizing (`w-full h-full`) and internal SVG viewBox scaling.
* Use Tailwind CSS 4 native classes (`backdrop-blur-xl`, `bg-white/10`, neon box shadows or multi-layered borders).
* Fonts: `Inter, system-ui, sans-serif` is currently used, might add `Fira Code` or similar monospace for the digital clock if it looks better, but standard sleek fonts work too.

# PRD: Widget UI Overhaul (Clock & Search)

## 1. Goal
Redesign the `ClockWidget` and `SearchWidget` to be modern, elegant, and visually consistent with a high-end desktop aesthetic (glassmorphism).

## 2. Requirements

### 2.1 ClockWidget Redesign
- **Unified Aesthetic**: All variants (`default`, `analog`, `wide`) should follow a consistent design language.
- **Elegant Typography**: Use clean, modern fonts (Inter/System stack) with optimized tracking and weight.
- **Variant 1: Default (2x2)**
  - Focus on readability and "breathing room".
  - Refined hierarchy between Hours/Minutes and Seconds/Date.
- **Variant 2: Analog (2x2)**
  - Minimalist luxury look. 
  - Thinner hands, more precise markers.
  - Smooth animation (optional but preferred).
- **Variant 3: Wide (4x2)**
  - More sophisticated layout.
  - Better integration of the background glass effect.
- **Consistency**: All variants should have a consistent background/border strategy (either all have glass backgrounds or all are transparent with high-contrast text).

### 2.2 SearchWidget Redesign
- **Fix "Double Border"**: Simplify the border logic to avoid visual clutter.
- **Refined Glassmorphism**: Better use of `backdrop-filter`, `opacity`, and `box-shadow`.
- **Icon Styling**: The search icon should look integrated, not like a "blob".
- **Interaction**: Smoother focus state transitions. 
- **Focus Mode**: When focused, the bar should feel "active" but not overly aggressive.

## 3. Constraints (Non-Functional)
- **Logic Preservation**: Do NOT modify dragging, resizing, or state management (e.g., `useLayoutStore` usage).
- **Theme Awareness**: Must work perfectly in both Light and Dark modes.
- **Adaptive Contrast**: Text must be legible on ANY wallpaper (light, dark, or busy).
- **Performance**: No heavy animations that cause lag.

## 4. Design Direction
- **Style**: Refined Glassmorphism (Higher opacity backgrounds for better legibility).
- **Colors**: Zinc-based neutrals for text; ensure sufficient contrast for placeholder text.
- **Spacing**: Increase padding where appropriate to create a "premium" feel.
- **Legibility**: Use backdrop-blur combined with higher opacity (e.g., 60-80%) and subtle text-shadows if needed.

# PRD: Refine Widget Interaction UI (Hover & Focus)

## 1. Goal
Refine the interaction states (hover/focus) of the `ClockWidget` and `SearchWidget` to be sophisticated and comfortable. Avoid "bright white" blocks and achieve a "minimal luxury" feel.

## 2. Requirements

### 2.1 Aesthetic Refinement (General)
- **Texture**: Maintain the "glass" quality. Backgrounds should remain translucent even in active states.
- **Opacity Balance**: 
  - Base opacity: ~50-60% for Light mode, ~20-30% for Dark mode.
  - Interaction opacity: DO NOT exceed ~70% in Light mode. Use subtle increments (+5-10%).
- **Cues for Interaction**: Instead of extreme whitening, use:
  - **Shadows**: Increase `box-shadow` depth on hover/focus.
  - **Borders**: Increase border opacity or slightly change border color.
  - **Scaling**: Subtle `scale-[1.01]` or `scale-[1.02]` is already in use; keep it subtle.

### 2.2 SearchWidget (Focus State)
- **Background**: Change from `bg-white/90` to something like `bg-white/70`.
- **Glow**: Use a very soft, large-radius glow (e.g., `shadow-indigo-500/10`) instead of a harsh white background.
- **Icon/Text**: The search icon and placeholder text should remain legible but not jarringly high-contrast.

### 2.3 WidgetContainer (Hover State - applies to Clock)
- **Background**: Change from `hover:bg-white/80` to `hover:bg-white/70`.
- **Shadow**: Enhance the shadow on hover to create a "lift" effect.
- **Border**: Slightly sharpen the border on hover (`border-white/60` instead of `/40`).

## 3. Constraints
- **Legibility**: Must maintain the visibility fixes from the previous task (placeholder text must remain readable).
- **Theme Awareness**: Tuning must be done for both Light and Dark modes.
- **Logic Preservation**: No changes to core functionality.

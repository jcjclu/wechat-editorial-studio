# WES gallery scroll cue · implementation prompt

Build a working, self-contained scroll-cue comparison page for WeChat Editorial Studio (WES). Use vanilla HTML, CSS and JavaScript. Match a calm editorial workspace with warm off-white in light mode, graphite in dark mode, blue-teal accents and system typography. The interaction is a native horizontal image rail on desktop and touch screens. Model text for the component is “Swipe to view” for English and “左滑查看更多” for Chinese.

## Layout

Place each cue right-aligned above its image rail, with a 12–13 px semibold label, a consistent 28 px minimum cue row, and a compact 28–36 px mark. Keep about 8 px between label and mark. Fit the cue at 320 CSS px, keep the mark within the rail width, and allow the label to wrap if needed. Let the next card peek into the rail. Use the same images, layout and type hierarchy for each variant so the marks and their motion are easy to compare.

## Seven variants

1. **Gliding arrow** — use one continuous shaft-and-tip shape. Translate the whole mark 6–8 px horizontally, pause briefly at full extension, and ease it back.
2. **Twin chevrons** — shift and brighten two compact chevrons in sequence. Offset the second by roughly 150 ms while preserving the horizontal direction.
3. **Sliding track** — slide a compact marker along a quiet 28 px track. Keep the track still and the marker inside its bounds at every frame.
4. **Advancing cards** — lightly overlap two outlined card shapes. Advance the front card 5–6 px so the rear card becomes more visible. Keep the actual gallery still.
5. **Stepping dots** — brighten and gently scale three dots from left to right with about 130 ms between them. The text label supplies the horizontal instruction.
6. **Three fading triangles** — draw three outlined right-facing play triangles with Lucide-style rounded joins and clear, even gaps. Light the first triangle, ease it down as the next lights, and reduce the peak brightness of each succeeding triangle. Keep the outlines inside the illustrated cue at every frame.
7. **Four fading triangles** — use the same flow with four marks. Test at actual display size against white and charcoal. Use a dark outline and light inner strokes with a muted luminance ramp. Start the waveform again smoothly after the last triangle fades.

## Motion and interaction

Animate `transform` and `opacity` only for the CSS examples. Use a short hold and gentle easing. For the two triangle cues, compare the actual transparent GIF assets at display size. Use a roughly 1.9 s cycle with a 300 ms offset between peaks. Start when about 60% of the sample is visible. After at least 24 CSS px of horizontal rail movement, fade the cue over 180 ms and retain the original layout. Base the threshold on the rail's position after any programmatic restore. An explicit keyboard-operable “Replay cue” button can show the cue again and rebase at the current rail offset.

Keep scrolling native. Give the rail a descriptive accessible name, a visible keyboard focus ring and native horizontal keyboard scrolling. Keep the cue outside the tab order, give the decorative mark `aria-hidden="true"`, and use `pointer-events:none` so the cue cannot intercept touch, pointer or wheel interaction. Under `prefers-reduced-motion`, retain the readable text and static mark, and dismiss immediately. Use a single `IntersectionObserver`, passive scroll listeners and local assets. Keep the theme contrast readable at 320, 390, 768 and 1280 CSS px.

## Deliverable and checks

Return one standalone HTML file with all seven interactive samples, CSS, JS and assets embedded. Check desktop keyboard, phone-sized touch, light and dark appearance, reduced motion, cue visibility before the first swipe, dismissal on horizontal movement and replay. Give every exported GIF a NETSCAPE2.0 loop count of 0 so it can play continuously; check the delivered bytes and play long enough to cross the previous three-play boundary. Keep a separate transparent PNG poster for the WES reduced-motion preview. Verify actual WeChat PC and phone playback separately after repasting the new assets into a fresh draft.

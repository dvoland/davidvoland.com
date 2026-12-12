Five Second FrenziE - web port
================================
Original: VB.NET WinForms game by David Voland (Computer Programming, Jan 18 2011, v1.0.0.1).

How to play locally: double-click index.html (works from file://) or put this folder on any static web host.
No build step, no network calls, no external libraries.

Files
  index.html      page shell
  css/style.css   classic-window look, dialogs, on-screen controls
  js/forms.js     layouts auto-generated from the original .Designer.vb files (positions, sizes, fonts, colors, z-order)
  js/logic.js     every screen and all 20 levels, ported from the original .vb code
  js/engine.js    small WinForms-style runtime (timers, MouseEnter/Click/DoubleClick, keys, MessageBox, context menus, scaling)
  assets/         images pulled out of the original .resx files (identical images de-duplicated) + icon.ico

Web adaptations
  - Title bar X = the original close prompt (Yes quits the game, No restarts the level).
  - Level 2: drag the right edge, bottom edge or corner grip of the window to resize it.
  - Right-click levels (9, 18 and 20): right-click on desktop; on touch, long-press or turn on "Right-click mode" (bottom right) and tap. On Level 18, right-click Abra and choose "Catch Abra" to catch him in place.
  - High scores live in this browser's localStorage, starting from the original top 5. Reset: High Scores > Options > Clear High Scores (same as the original).
  - Touch: on-screen SPACE bar (Level 1; hold it to fill quickly), arrow pad (13, 15, 16, 19), letter keys (11). Hover levels work by touching and dragging your finger. On a phone, Levels 3 and 4 can also drag an on-screen mouse cursor, and Levels 5 and 12 can drag a wand. The space bar and the arrow pads on levels 15 and 16 stay hidden until you show them.
    "Show On-Screen Controls" (bottom center) toggles those controls. The label switches to "Hide On-Screen Controls" while they are on, including on screens that have nothing extra to show.
  - Secret level picker: click the tiny spot on the sun's sunglasses on the title screen. The touch target is larger on phones; the sunglasses themselves stay the same size.

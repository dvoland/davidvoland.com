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
  - Right-click levels (9 and 20): right-click on desktop; on touch, long-press or turn on "Right-click mode" (bottom right) and tap.
  - High scores live in this browser's localStorage, starting from the original top 5. Reset: High Scores > Options > Clear High Scores (same as the original).
  - Touch: on-screen SPACE bar (Level 1), arrow pad (13, 15, 16, 19), letter keys (11). Hover levels work by touching and dragging your finger.
    "On-screen controls" (bottom right) toggles the on-screen keys on any device.
  - Secret level picker: click the tiny spot on the sun's sunglasses on the title screen.

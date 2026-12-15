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
  - Scoreboard: js/leaderboard.js adds the "© 2011 David Voland · Remastered 2026" line on the title screen and a retro scoreboard inside the High Scores dialog and the final score screen (World | Local tabs, top 5, More = full list sorted by time or date). Local runs are saved in localStorage "fiveSecondFrenzie.localRuns" (the original "fiveSecondFrenzie.topScores" key is still written). Until WORKER_URL is set, it makes no network requests and World shows "coming soon" with the original 2011 scores. End of game: a message box shows the rank in this browser and in the world and asks "Post to world leaderboard?" (Yes / No). Only Yes sends the score to the Worker; either way it is saved locally. The name box starts with "Anonymous" selected, and on phones an invisible input is focused during the Game Over OK tap so the keyboard can stay up.
  - Local scores live in this browser's localStorage and start empty (real runs from the old top-5 list are imported once). Reset: High Scores > Options > Clear Local Scores.
  - Touch: on-screen SPACE bar (Level 1; hold it to fill quickly), arrow pad (13, 15, 16, 19), letter keys (11). Hover levels (3, 4, 5, 7, 12) do not respond to a finger dragged across the screen. Show the on-screen controls and drag the mouse cursor (levels 3 and 4) or magic wand (levels 5, 7 and 12). A quick tap on the cursor or wand clicks whatever its tip is on, and a quick tap on a revealed target still reaches that target. Level 4's cursor appears only while the maze is running, sits inside the Start shaft, and only its arrow tip can touch a wall or the goal.
    On-screen controls reset every level. They start on for levels 11, 13 and 19, and off everywhere else. "Show On-Screen Controls" appears only on Levels 1–20 on a phone (hidden on the title, instructions, about, top scores, final score, and finished screens, and hidden on desktop). The label switches to "Hide On-Screen Controls" while they are on. Holding an arrow key on desktop Levels 13, 16 and 19 repeats on its own, fast enough to finish inside 5 seconds; the phone arrow pad is unchanged.
  - Secret level picker: click the tiny spot on the sun's sunglasses on the title screen. The touch target is larger on phones; the sunglasses themselves stay the same size.

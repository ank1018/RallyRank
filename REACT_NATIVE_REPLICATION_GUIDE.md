# Cursor Prompt: Build RallyRank in React Native

**Instructions**: Open the project in Cursor, then use the prompt below in a new chat. Keep `REACT_NATIVE_REPLICATION_GUIDE.md` in the project (or in the same workspace) so Cursor can reference data models, Firestore schema, and screen behavior.

---

## Prompt (copy from here)

```
Create a new React Native app named RallyRank that replicates the Android app documented in REACT_NATIVE_REPLICATION_GUIDE.md in this project.

**Use the React Native CLI to create the app first:**
  npx @react-native-community/cli@latest init RallyRank
Then implement all features inside this project (or open the generated RallyRank folder in Cursor and continue there).

Read REACT_NATIVE_REPLICATION_GUIDE.md fully first. Then implement:

1. **Setup**: Inside the CLI-created project: add React Navigation (bottom tabs: Play, Matches, Analysis, Profile), Firebase (Auth Phone + Firestore). Use the exact Firestore schema, security rules, and TypeScript data models from the guide.

2. **Auth**: Login screen with name + phone → Send OTP → 6-digit code → Verify. On success, save UserProfile to Firestore (displayName, appId from AppIdGenerator, phoneNumber) and update appIdIndex + phoneIndex. Show main app only when signed in.

3. **Play tab**: 
   - Match setup: Format (Singles/Doubles), Best of (1/3/5), Team 1 & Team 2 player slots. Each slot: text input with suggestions from player mates + self (filter by name/appId/phone, exclude already selected). "Add new player" opens sheet: input Player ID / phone / name → resolve via lookup or unregistered → add to player mates if new → set slot. "Start match" begins live scoring.
   - Live scoring: Scoreboard (format, timer, team rows with serving dot + previous set scores + current score), First server selector (before first point), Best-of selector, Announcement strip, Court view (net, player zones, serving indicator), two +1 buttons (one per team). Undo/Redo. Badminton rules: 21 points per set, win by 2, cap 30; setsToWinMatch 1/2/3.
   - On match end: show Winner dialog; on OK save MatchRecord to users/{uid}/matchHistory, update UserProgress on users/{uid} (infer user team by display name, update wins/losses/sets/points), then reset to setup.

4. **Matches tab**: List match history (orderBy playedAtMillis desc, limit 50). Each card: format, date/time, Team1 vs Team2, set scores, Winner.

5. **Analysis tab**: Table with header Player | W | L | Win %. First row: current user (display name + " (you)") with wins, losses, win rate from UserProgress. Remaining rows: player mates (display label; W/L/Win % can be "—").

6. **Profile tab**: Show Player ID (appId), avatar (photoUrl or initial), display name, phone. Edit profile: display name, photo URL; save to Firestore and update indices. Player mates list (SavedPlayerLabel: "Name (APPID)" or "Name (unregistered)"); delete mate; "Add player" sheet (resolve by ID/phone/name, add to mates). Sign out.

**Page layout (screen structure)**:
- **Login**: Full-screen; centered column: title "RallyRank", subtitle, name field, phone field (or after OTP: code field), primary button, "Change number" link when OTP sent, error text below. Padding ~24.
- **Match setup (Play tab)**: Full-screen scrollable column: title "Match setup", subtitle, one card (ScoringSurface, rounded 12): Format row (Singles/Doubles buttons), Best-of row (1 / 3 / 5), then two columns side by side — "Team 1 (left)" with 1 or 2 player slots, "Team 2 (right)" same; each slot = label + text input + "Add new player" link. Full-width "Start match" button below. Padding ~24.
- **Live scoring – portrait**: Top to bottom: (1) Top bar (ScoringSurface, rounded 8): left = placeholder icons (View, Chat, Voice), right = Undo, Redo, Menu. (2) Scoreboard card. (3) First server row (optional; only when 0–0). (4) Best-of row. (5) Announcement strip (AnnouncementStripBg, rounded 8). (6) Court view (flex 1, max height ~200 in portrait). (7) Row of two equal +1 buttons (one per team). Padding 8 between sections.
- **Live scoring – landscape**: Same sections; court and buttons in one row: court takes remaining width on left, score buttons in a vertical column on the right (min width ~140), equal height.
- **Matches**: Column: title "Matches", subtitle, then scrollable list of cards (format badge, date, "Team1 vs Team2", set scores, Winner). Padding 24; empty state text if no matches.
- **Analysis**: Column: title "Analysis", subtitle, table: header row (Player | W | L | Win %), then one row per player (self first with "(you)", then mates). Padding 24.
- **Profile**: Scrollable column: title "Profile", Player ID block, avatar + name + phone, Edit profile button; "Player mates" section with list (label + delete) and "Add player" button; Sign out at bottom. Padding 24. Modals: Edit profile form, Add player sheet.

**Court design** (badminton court for live scoring):
- **Aspect ratio**: Court is horizontal (wider than tall). Use aspect ratio width∶height = 13.4∶6.1 (badminton length∶width in meters), i.e. ~2.2∶1. Court background: ScoringCourt (#3A3A3C). Inner padding ~6.
- **Lines** (ScoringLine #E5E5EA, stroke ~2): (1) Outer rectangle (full court boundary). (2) Vertical net band at center (NetColor #98989D), width ~2% of court. (3) Horizontal center line (half-court). (4) Two short service lines: vertical lines each side of net at proportional distance (front court ≈ 1.98/6.7 of half-court length from net).
- **Singles**: Left half = Team 1 zone, right half = Team 2 zone. One PlayerZone per side: centered content — optional serving dot (10×10, ServiceIndicator, rounded), person icon (14), player name (bodySmall, 2 lines max).
- **Doubles**: Same court lines. Each half split into 2×2 grid. Team 1 (left): top row = Player 1 (left) and Player 2 (right); bottom row empty (or placeholder). Team 2 (right): top row = Player 3 (left) and Player 4 (right); bottom row empty. Only the serving player’s zone shows the serving dot. PlayerZone: same content (dot + icon + name), centered in each quadrant.

**Colors to use** (dark scoring theme; use these hex values consistently):
- ScoringBackground: #1C1C1E (main screen background)
- ScoringSurface: #2C2C2E (cards, inputs, top bar)
- ScoringCourt: #3A3A3C (court area)
- ScoringLine: #E5E5EA (court lines)
- NetColor: #98989D (net band)
- ScoringTextPrimary: #E5E5EA (main text)
- ScoringTextSecondary: #98989D (hints, labels)
- ServiceIndicator / ScoringAccent: #5AC8FA (buttons, links, Player ID, serving dot, accents)
- AnnouncementStripBg: #2C4A5E (announcement strip behind text)
- ScoringSetWin: #34C759 (highlight for set score that won the set)
- Error: theme error or red for "(unregistered)" label

Implement ScoringEngine.scorePoint, MatchRecord.fromMatchState, and all Firestore paths exactly as in the guide so the app works with the same Firebase project as the Android app.
```

---

## Optional: Create in a new folder

If you want the React Native app in a separate folder: from the parent directory run  
`npx @react-native-community/cli@latest init RallyRank`, then copy `REACT_NATIVE_REPLICATION_GUIDE.md` into the new `RallyRank` folder, open that folder in Cursor, and run the prompt above. Cursor will have the guide in context for data models and Firestore.

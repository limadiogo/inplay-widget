# Live Basketball Match Tracker — Technical Specification

Pure vector SVG + CSS live match tracker for basketball (zero `<canvas>`, zero external runtime dependencies).

## 1. Visual Stage Layers

1. **Parquet Court and Arena (`stageBack`)**: 2.5D FIBA/NBA proportional court (`28 m × 15 m`) with alternating hardwood planks, shaded paint keys, 3-point arcs, free-throw lines, center circle, and arena lighting.
2. **Curved LED Billboard (`stageLed`)**: 3-sided LED ribbon around the court displaying configurable brand text (defaults to `LIVE`). Changes color and message for high-impact events (3PT, 2PT, Timeout, Foul, Half-Time, Full-Time, Video Review).
3. **Vector Overlay (`overlay-svg`)**: Directional team possession polygon and illuminated shot trajectory arc (`shotTrail`) toward the hoop, or rim-bounce rebound path (`missTrail`).
4. **Shot Result Layer (`ShotResultLayer`)**:
   - **Made shot (`+1`, `+2`, `+3`)**: Expanding ring around the rim (larger ring on 3PT, glow on free throws), animated points badge, net sway, and scoreboard bump.
   - **Missed shot**: Ball bounces off the rim toward the rebound zone with an animated `×` indicator.
5. **3D Vector Basketball (`xy-blob`)**: Inline SVG orange basketball with curved seams, floor shadow, pulsing team ring, dribble bounce, arc scaling on shots, and team/player label.
6. **Jump Ball Layer (`JumpBallLayer`)**: Vertical tip-off animation at center court.
7. **Foreground Backboards and Rims (`stageHoops`)**: Glass backboards, red rims, and white nets layered above the ball for realistic depth.
8. **Fullscreen Overlays and Ticker**: Timeout overlay (light beams + pulsing dots), Foul / Ejection, Free Throw Awarded, Clock Stopped, Video Review, period interstitials, and animated event ticker.

## 2. Event Code Mapping (`sc`)

Side encoding rule: `side = Math.floor(sc / 10000)` (`1` = home, `2` = away, other = neutral); `base = sc % 10000`.

| Base | Event | Visual Behavior |
| :--- | :--- | :--- |
| `1062` | Possession / Shot | Possession polygon + dribbling ball at `(x, y)` |
| `1077` | Possession XY | Possession polygon + GPU-translated ball + camera pan |
| `1074` | 2-Point Made | Shot arc to hoop + net sway + ring + `+2` badge + score bump |
| `1075` | 3-Point Made | Long arc + expanded ring + `+3` badge + LED billboard + score bump |
| `1095` | 2-Point Missed | Shot arc to rim + bounce to rebound zone + `×` marker |
| `1094` | 3-Point Missed | Long arc to rim + bounce to rebound zone + `×` marker |
| `1078` | Free Throw Awarded | Free throw overlay + ball positioned at free-throw line |
| `1079` | Free Throw Made | Arc from free-throw line + rim glow + `+1` badge |
| `1080` | Free Throw Missed | Arc from free-throw line + rim bounce + `×` marker |
| `1081` | Timeout | Fullscreen overlay with animated light beams in team color |
| `1122` | Timeout Over | Closes timeout overlay with brief status card |
| `1086` | Foul | Fullscreen foul overlay with whistle icon and team color |
| `1121` | Ejection | High-contrast red ejection fullscreen overlay |
| `1112`–`1114` | Rebound (Total / Defensive / Offensive) | Rebound pulse + possession switch + ticker update |
| `1109`, `1110`, `1133` | Jump Ball / Tip-Off | Vertical ball animation at center court |
| `1115` | Steal | Event card + possession switch |
| `1116`, `1117` | Turnover (Violation / Out of Bounds) | Team-colored event card |
| `1124` | Block | Event card + defensive pulse |
| `1120` | Substitution | Substitution event card |
| `1118`, `1119` | Clock Stopped / Adjustment | Overlay with clock icon |
| `1123` | Video Review | Blue video-review overlay + LED billboard theme |
| `1085`, `1087`–`1092` | Start of Q1–Q4 / H1–H2 / OT | Period start interstitial |
| `1082`–`1084`, `1135` | End of Quarter / Half / Match / OT | Period or match end interstitial |
| `1139` | Early Payout | Celebratory fullscreen overlay |

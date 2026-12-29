# Live Tennis Match Tracker — Technical Specification

Pure vector SVG + CSS live match tracker for tennis (zero `<canvas>`, zero external runtime dependencies).

## 1. Visual Stage Layers

1. **Stadium and 2.5D Court (`stageBack`)**:
   - Three court surfaces: `hard` (blue), `clay` (terracotta), and `grass` (striped green). Can be set explicitly via `config.surface` or inferred from tournament metadata.
   - Official proportional dimensions (`23.77 m × 10.97 m` doubles, `8.23 m` singles, `6.40 m` service boxes).
   - Dynamic highlighting of the server's half and diagonal service box (deuce vs advantage court computed from current `POINTS`).
2. **Curved LED Billboard (`stageLed`)**: 3-sided LED ribbon around the court displaying configurable brand text (defaults to `LIVE`), reactive to Ace, Break Point, Game, Set, Match Over, Challenge, and Rain Delay.
3. **Serve Direction Cone (`cone-layer`)**: Three concentric animated layers positioned on the server's baseline and aimed toward the diagonal service box.
4. **Shot Trail, Impact Pulse, and LET (`overlay-svg`, `impact-pulse`, `let-label`)**:
   - Luminous shot trajectory arc with fading trail.
   - Circular bounce pulse on impact and expanded shockwave on Ace.
   - Floating `LET` callout above the net.
5. **3D Vector Tennis Ball (`xy-blob`)**: Optic yellow-green ball (`#D8F032`) with curved white seams, spin animation, serve bounce, oval shadow, and player label.
6. **Foreground 3D Net (`stageNet`)**: Side posts, white top tape, perspective mesh, and net tremor animation on lets and faults.
7. **Score Updates and Fullscreen Overlays**:
   - Rolling score transition banner on points.
   - Center-pop `ACE!` animation.
   - Skewed slide-in banners for `GAME`, `BREAK`, `DOUBLE FAULT`, `CHALLENGE`, and `GAME, SET & MATCH`.
   - Gold `BREAK POINT` / `SET POINT` / `MATCH POINT` highlight banner.
   - Set interstitials (`1st Set` through `Final Set`) and general alerts (Medical Timeout, animated Rain Delay).

## 2. Event Code Mapping (`sc`)

Side encoding rule: `side = Math.floor(sc / 10000)` (`1` = Player 1 / Home, `2` = Player 2 / Away); `base = sc % 10000`.

| Base | Event | Visual Behavior |
| :--- | :--- | :--- |
| `1113` | Serve | Bouncing ball on baseline (deuce/ad) + diagonal cone + service box highlight |
| `1114` | Point | Cross-court trajectory + impact pulse + rolling score update |
| `1115` | Fault / Point | Net/out trajectory or point update + rolling score banner |
| `1116` | Double Fault | Ball hits net + red pulse + double fault banner |
| `1117` | Ace | Fast serve into service box + shockwave + fullscreen `ACE!` + LED billboard |
| `1118` | Break Point | Gold highlight banner (Break / Set / Match Point) + LED billboard |
| `1119` | Game | Game / Service Break banner with winner name + LED billboard |
| `1120` | Game Stats | Quick in-stage stats card |
| `1121` | 1st Serve Let | Ball touches net tape + floating `LET` label |
| `1122` | 2nd Serve Let | Ball touches net tape + floating `LET` label |
| `1123` | End of Match | Fullscreen match-over celebration with winner and final score |
| `1124` | End of Set | Set-end interstitial with partial score |
| `1125` | Tie-Break Point | Shot trajectory + impact pulse + numeric tie-break score roll |
| `1126` | Injury / Medical Break | Fullscreen medical timeout alert |
| `1127` | Rain Delay | Fullscreen alert with animated diagonal rain |
| `1128` | Point / Challenge | Point trajectory or challenge prompt |
| `1129` | Challenge Accepted | Green challenge-upheld banner |
| `1130` | Challenge Denied | Red challenge-denied banner |
| `1134`–`1138` | Set 1–4 / Final Set | Set-start interstitial |

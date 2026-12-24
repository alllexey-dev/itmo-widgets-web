// The mark of ITMO.Widgets in the 108 x 108 field of the app icon (app/src/main/res/drawable/ic_launcher_foreground.xml)
export const MARK = { fill: "M22,36a14,14 0,1 1,28 0a14,14 0,1 1,-28 0ZM58,72a14,14 0,1 1,28 0a14,14 0,1 1,-28 0Z", line: "M63,27A18,18 0,0 1,81 45M27,63A18,18 0,0 0,45 81" };
// Parts of the mark: distance from a point of the field to the edge of a part, below 0 inside; colours are lighter than in the icon where
// light on the dark would not show them
const disc = (x, y) => (a, b) => Math.hypot(a - x, b - y) - 14, arc = (x, y, sx, sy) => (a, b) => { const u = (a - x) * sx, v = (b - y) * sy; return (u >= 0 && v >= 0 ? Math.abs(Math.hypot(u, v) - 18) : Math.min(Math.hypot(u - 18, v), Math.hypot(u, v - 18))) - 6; };
export const PARTS = [{ col: "#ff2a66", at: disc(36, 36) }, { col: "#2f63ff", at: disc(72, 72) }, { col: "#ffba0a", at: arc(63, 45, 1, -1) }, { col: "#2ed021", at: arc(45, 63, -1, 1) }];
// The white tile of the icon with round corners
export const tile = (a, b, R = 25) => { const u = Math.abs(a - 54) - 54 + R, v = Math.abs(b - 54) - 54 + R; return Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0) - R; };

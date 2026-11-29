# Friends graph - `/admin/graph`, administrator

`FriendsGraphPage` (`src/app/features/graph/`) draws the whole friendship network the way a notes
app draws its graph of notes: a dot per person, a line per friendship, laid out by forces. It reads
`GET /api/admin/friends/graph` once (`docs/contracts/admin.md`, Friends graph, in
`itmo-widgets-backend`): every user as `{isu, name, pictureUrl}`, accepted friendships and pending
requests as pairs of ISU numbers. The page only reads.

## What is drawn

- **A dot** is a person. Its radius grows with the number of accepted friends (`radiusOf` in
  `layout.ts`: `4 + 2.2 * sqrt(friends)`), so the best connected stand out without hiding the rest.
- **A line** is a friendship; **a dashed line** is a request nobody answered yet, with an arrowhead
  at the person who was asked. The legend in the corner says so, so the meaning is not in a colour.
- **Everybody with a friend or a request** is on screen, so every link Backend sent is drawn.
  People nobody is linked to (no friend, no request sent or got) are hidden at first:
  `Показывать людей без друзей и заявок (<count>)` adds them (`all=1` in the address), as dots
  around the network.
- **Names** are on the canvas: those of the best connected people from afar, the rest as the
  camera comes closer (`labelAlpha` in `paint.ts`). A name that would touch one already drawn is
  left out, larger dots first, so a dense part reads as a few names; the people of a highlight
  always keep theirs, above the dot when the place under it is taken. A user without a stored name is `ИСУ <isu>`.
- The line above the graph counts what is drawn: `778 человек · 880 дружб · 54 заявки` (requests
  only when there are some). The same line is the accessible name of the picture.

A link that names a user Backend did not send, a user with themselves or a pair already seen is
dropped (`censusOf` in `model.ts`): one line per pair.

## Moving around

| Input                                | What happens                                                                    |
| ------------------------------------ | ------------------------------------------------------------------------------- |
| drag the background                  | moves the picture                                                               |
| wheel, trackpad pinch, two fingers   | zooms about the pointer or the fingers, within the limits below                 |
| `Приблизить`, `Отдалить`             | zoom about the middle, in steps of 1.5                                          |
| `Показать всё`                       | brings the whole network into view                                              |
| mouse over a dot                     | highlights the person, their links and neighbours; the rest fades               |
| drag a dot                           | pulls the person, the layout follows; on release they are let go                |
| click or tap a dot                   | picks the person: a ring, their circle stays highlighted, a card over the graph |
| click or tap the picked dot          | opens the user's card (`/admin/users/<isu>`)                                    |
| Ctrl or Cmd click, the middle button | opens anybody's card in a new tab, picked or not                                |
| click or tap empty space             | picks nobody                                                                    |

- The zoom goes in to 4 and out to half the size the whole network has when it fits the canvas
  (`minZoom` in `scene.ts`): the picture never becomes a few huge circles or a speck.
- While the mouse is over a dot, a card in the top right corner names the person: the name,
  `ИСУ <isu> · 5 друзей · 1 исходящая заявка · 2 входящие заявки`. It is in a corner so it never
  covers the circle the hover shows, and it is not shown for the picked person, whose own card
  says the same.
- The wheel over the graph zooms it and does not scroll the page; on a phone the graph ends above
  the bottom of the screen, so the page needs no scrolling.
- A press that moves less than 5 px is a click, more is a drag: dragging never opens anybody.
- With `prefers-reduced-motion` the camera and the highlight jump instead of moving.

## Search and the picked person

`Найти человека` (an Astryx `Typeahead`) searches the loaded people, without a request: every word
typed starts a word of the name (`ё` reads as `е`, a hyphenated surname counts as two words), or
the digits typed start the ISU. Before anything is typed it offers the best connected people. Up to
8 matches, the best connected first, each with the ISU, the friends and the requests.

A person is picked by a click on their dot or by choosing a match of the search (`isu=<isu>` in
the address): a ring marks the dot, their circle stays highlighted while nothing else is hovered,
and a card over the graph shows the avatar, the name, the line of figures, `Открыть карточку` (a
link to `/admin/users/<isu>`) and `Очистить выбор`. The field shows the pick as a token with its
own clear button. A person found by the search or named in the address is brought into view with
everybody linked to them: the camera fits the whole circle into the room the card and the names
leave free (`viewOnCircle` in `scene.ts`; more room at the top on a narrow canvas, where the card
takes two rows), never closer than 2.2, and a person nobody is linked to is shown alone at 1.4 or
closer. A click leaves the camera where it is, so the dot stays under the pointer for the second
click that opens the card.

- Picking somebody nobody is linked to turns the switch on (they are not on screen otherwise);
  turning it off again lets that pick go.
- The card of a user in Пользователи has `В графе друзей`, which opens this page with the user
  picked.
- The picked person is in the address when their card opens, so the browser's Back returns to the
  graph with that person picked and in the middle.
- An `isu` in the address that Backend did not send (an account that is gone, a typo) shows the
  toast `Такого человека в графе нет` and leaves the address.

## States

A spinner until the answer, `Не удалось загрузить граф` with `Повторить` on a failure (a Backend
without the route answers 404 and shows the same), `Пользователей пока нет` for an empty answer,
`Пока никто не подружился` with `Показать всех` when nobody has a friend yet. A moderator gets the
shell's `Нет доступа` without a request.

## How it is built

| Module             | What it holds                                                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `types.ts`         | the wire shapes, written by hand until the OpenAPI snapshot has the route                                                                                     |
| `model.ts`         | `censusOf` (friends and requests per user, totals), `networkOf` (who is on screen, links, neighbours), `findPeople`, `topPeople`                              |
| `layout.ts`        | `Layout`: the d3-force simulation, stepped by the scene; when the people change, those who stay keep their places and those who join start around the picture |
| `scene.ts`         | `Scene`, DOM-free: the camera, pointer gestures (click, drag, pan, pinch, wheel), the hover and the pick, and `frame`, which advances everything that moves   |
| `paint.ts`         | draws a scene on a 2D canvas: one path per look, arrowheads of requests, names only for dots in view and only where they do not touch                         |
| `GraphCanvas.tsx`  | the canvas: sizes it to its box and the device pixel ratio, feeds pointer input to the scene, runs frames only while something moves, shows the hover card    |
| `FriendsGraphPage` | the page: the request, the search, the switch, the picked card, the address                                                                                   |

- **Canvas, not SVG.** The network is a few hundred people today, which SVG would carry, but the
  page should not have to be rewritten as the app grows: a frame is a handful of fills and strokes
  whatever the number of people. Measured on the demo
  network (1 480 people, 934 links) a frame with the layout running and a highlight on takes about
  3.5 ms; 5 000 people take about 15 ms while the layout runs and less once it rests. Hit testing
  is a scan of the dots (0.04 ms at 5 000).
- **d3-force** (`d3-force` 3.0.1, with `d3-quadtree`, `d3-dispatch` and `d3-timer` it brings) is
  the only dependency added: links, a many-body repulsion with a Barnes-Hut quadtree, a pull to
  the middle that keeps separate groups in one picture, and collisions. It injects no styles and
  lives only in the chunk of this page. Its own timer is not used: `Scene.frame` steps it, so the
  layout, the camera and the highlight share one `requestAnimationFrame` loop that stops when all
  three rest.
- The first layout runs for up to 60 ms before the first frame, so the page opens on a formed
  picture (at the real size it is at rest by then), and the layout is the same on every visit:
  d3-force starts from its own spiral and its own random source.
- **Colours** are design tokens resolved by the browser: hidden `fg-ink-*` elements take a token as
  their `color` (`graph.css`), and the canvas draws with the computed values, read again when the
  theme mode or the system scheme changes. People are `--color-data-neutral`, the person in focus
  and their links `--color-data-categorical-blue` (the first series of the statistics charts),
  lines `--color-text-secondary`, names `--color-text-primary` over an outline of the card's
  surface.

## Tests

- `model.test.ts`: friends and requests sent and got per user and the totals, dropped links, the
  name of a user without one, who is on screen with and without the people nobody is linked to,
  the direction of a request, the search by words of the name, by `е` for `ё`, by the start of the
  ISU, its order and limit.
- `layout.test.ts`: the layout comes to rest with nobody on top of anybody, is the same every time,
  sizes a dot by the friends, keeps the places of the people who stay and starts the rest around
  them, holds and releases a dragged dot.
- `scene.test.ts`, on a layout at rest: the whole network in view with room around it, the dot
  under a point, a click that picks and a click on the picked person that opens, the camera left
  alone by such a pick, a click with a modifier, a tap, a click on empty space, dragging a
  person, dragging the background, a press that barely moves, the wheel about the pointer and its
  limits in and out, the zoom buttons and `Показать всё`, a pinch, the highlight of the hovered
  person and their neighbours, a picked person in view with their whole circle on a wide and on a
  narrow canvas, a picked person nobody is linked to, a person who is not on screen, no motion on
  request, the pick and the places kept when the people change.
- `FriendsGraphPage.test.tsx`, through the whole app: the count of what is drawn and the legend,
  the navigation item, the switch and its place in the address, the search by name and by ISU, the
  direction of a request, the offer before typing, a search without matches, a person from the
  address, a person without a name, an unknown ISU in the address with its toast, the name under the mouse, a click that picks and a second
  one that opens the card, the way back to the picked person, a click on empty space, a drag that
  opens nobody, both empty states, one request for
  everything, a failure with a retry, no access for a moderator. jsdom lays nothing out and draws
  nothing: the tests give the canvas a size and find a dot by moving the mouse over it.

Synthetic people and the Backend stand-in are in `src/app/test/graph.ts` (`graphUserOf`, `graphOf`,
`graphBackend`, `mockGraph`, and `networkOver`, which invents a repeatable network over a list of
users). The demo graph is in `src/app/test/demo/admin.ts`: a network invented over the users of the
demo list, classmates of one group first, so a dot opens a card that exists; the card counts its
friends from the same network, and so do the friendships and the people with friends of the demo
Статистика.

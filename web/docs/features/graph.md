# Friends graph - `/admin/graph`, administrator

`FriendsGraphPage` (`src/app/features/graph/`) draws the whole friendship network the way a notes
app draws its graph of notes: a dot per person, a line per friendship, laid out by forces. It reads
`GET /api/admin/friends/graph` once (`docs/contracts/admin.md`, Friends graph, in
`itmo-widgets-backend`): every user as `{isu, name, pictureUrl}`, accepted friendships and pending
requests as pairs of ISU numbers. The page only reads.

The page also reads an optional `group` of a user, `{name, course, facultyShortName} | null`
(`GroupData` of the admin contract: the latest group, null for a user without one). **Backend does
not send it yet**; it is what the colourings below need. While no user carries a group there is no
colour switch and the page is the one described without it.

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
- The line above the graph counts what is drawn: `717 человек · 864 дружбы · 51 заявка` (requests
  only when there are some). The same line is the accessible name of the picture.

A link that names a user Backend did not send, a user with themselves or a pair already seen is
dropped (`censusOf` in `model.ts`): one line per pair.

## Colours

`Цвет точек`, a segmented control beside the switch, has three options that keep their places:
`Без цвета` (one colour, the page as it was), `Факультеты` and `Курсы`. The choice is `color=faculty`
or `color=course` in the address; any other value, and any value while the answer names no groups,
is no colouring.

- **By faculty.** The eight largest faculties have a colour each; the rest share the neutral of
  `Другие`. A faculty takes the colour of its rank among all users Backend sent, not among those
  on screen, so it keeps the colour when the people nobody is linked to are shown or hidden.
- **By course.** One step of an ordered scale per course from 1 to 6: four steps of blue for the
  first four, two of orange for the fifth and sixth. Any other course (0 is a group whose course
  ITMO does not name) is with `Другие`.
- **A person without a group** is a hollow dot in both: an outline, not one more grey.
- **The legend** (`Факультеты` or `Курсы`, over the legend of the lines) lists the colours with
  the number of people on screen: faculties by that number, courses in their order, `Другие` and
  `Без группы` last. An entry is a switch: under the pointer or the focus it lights its people for
  a look (the rest fade, the links inside stay), a click keeps the light on until the next click,
  a pick or a click on empty space. A person under the pointer comes before that light, and the
  light before the picked person.
- **The cards** of the picked person and of the person under the pointer have one more line, in
  every mode once the answer names groups: `ФПИиКТ · 2 курс · P3212`, or `Без группы`, with a
  sample of the colour before it under a colouring. The meaning of a colour is never in the colour
  alone.
- **The highlight** under a colouring does not repaint anybody: the person in focus keeps their
  colour and gets a ring, their links and the ring of the pick are drawn in the ink of the text
  (the blue of the page without a colouring is a faculty here).
- **The layout gathers the people** of one faculty, or of one course, under a colouring
  (`forceCluster` in `layout.ts`): a weak pull to the middle of the person's cluster, a push
  between two clusters whose rooms overlap, and links between two clusters at 0.7 of their
  strength. It is gentle on purpose: on the hardest case (clusters that have nothing to do with
  the friendships) people end up a third closer to their own and a link gets one and a half times
  as long, so somebody whose friends are elsewhere stays between the two instead of being torn
  away. A cluster is the faculty or the course itself, not the shade: the faculties of `Другие`
  each keep to themselves, and people without a group are left to their friends. Without a
  colouring there is no such force and the layout is the one of friendships alone.
- **Switching** the mode keeps everybody where they are and lets the layout carry them to the new
  arrangement (it is heated to 0.5, never rebuilt); the camera shows the whole picture again, or
  follows the picked person. With `prefers-reduced-motion` the new arrangement is computed at once
  (up to 250 ms) and shown without the way to it.
- **The name of a cluster** stands in the middle of its people on a plate of the surface
  (`ФПИиКТ`, `2 курс`) for shades with a colour of their own and at least 12 people on screen. It
  fades under a highlight, and names of people keep clear of it.

Tried and left out: a name above its cluster (among clusters that touch it reads as the name of
the neighbour) and a soft hull under each cluster (clean while clusters are apart, mud where they
overlap, as courses do).

Colours come from Astryx's data tokens (`graph.css`, the `fg-ink-*` probes): the categorical
accents in the order of the statistics charts without cyan and indigo, which small dots do not
keep apart from blue, teal and purple; `--color-data-neutral` for the others; the sequential blue
and orange ramps for the courses, each mode of the theme taking the steps that show on its
surface (`light-dark()`), a later course further from it.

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
| `На весь экран`                      | the graph with its toolbar fills the screen; the same button or Esc returns     |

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

### Full screen

`На весь экран`, the last of the buttons over the canvas, puts the whole graph on the screen: the
toolbar (the search, both switches, the count) and the canvas with its cards, legends and buttons,
so everything stays in reach. The button becomes `Выйти из полноэкранного режима`; Esc returns too.

- `useFullscreen` asks the browser for its own full screen on `.fg-root`. Where an element cannot
  have one (an iPhone has it for video alone) or the browser refuses, the mode is `css`: the same
  element is fixed over the viewport, and the hook takes Esc itself, unless something inside
  (a menu of the search) already took it.
- The element has the background of the page: in the browser's full screen it would be on black.
  Astryx opens menus, tooltips and toasts in the top layer, over the full screen.
- The canvas follows its box as ever: the middle of the picture stays in the middle, and a camera
  that shows the whole network fits it to the new size.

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

| Module             | What it holds                                                                                                                                                                                              |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `types.ts`         | the wire shapes, written by hand until the OpenAPI snapshot has the route; `GraphUser.group` is optional, Backend does not send it yet                                                                     |
| `model.ts`         | `censusOf` (friends and requests per user, totals), `networkOf` (who is on screen, links, neighbours), `findPeople`, `topPeople`                                                                           |
| `coloring.ts`      | `coloringOf`: the shade of every person on screen, the legend and the clusters, by faculty or by course                                                                                                    |
| `layout.ts`        | `Layout`: the d3-force simulation, stepped by the scene; when the people change, those who stay keep their places and those who join start around the picture; `cluster` gathers the people of a colouring |
| `scene.ts`         | `Scene`, DOM-free: the camera, pointer gestures (click, drag, pan, pinch, wheel), the hover and the pick, and `frame`, which advances everything that moves                                                |
| `paint.ts`         | draws a scene on a 2D canvas: one path per look, arrowheads of requests, names only for dots in view and only where they do not touch                                                                      |
| `GraphCanvas.tsx`  | the canvas: sizes it to its box and the device pixel ratio, feeds pointer input to the scene, runs frames only while something moves, shows the hover card                                                 |
| `Study.tsx`        | the line of a card that says where a person studies, and the sample of a colour                                                                                                                            |
| `useFullscreen.ts` | full screen for an element: the browser's own, or a mode for CSS where there is none                                                                                                                       |
| `FriendsGraphPage` | the page: the request, the search, the switches, the legends, the picked card, the address                                                                                                                 |

- **Canvas, not SVG.** The network is a few hundred people today, which SVG would carry, but the
  page should not have to be rewritten as the app grows: a frame is a handful of fills and strokes
  whatever the number of people. Measured on the demo
  network before the colourings (1 480 people, 934 links) a frame with the layout running and a
  highlight on takes about 3.5 ms; 5 000 people take about 15 ms while the layout runs and less
  once it rests. Hit testing is a scan of the dots (0.04 ms at 5 000). A colouring adds two fills
  per shade to a frame and, to a step of the layout, one pass over the people and one over the
  pairs of clusters; switching the mode on the demo (717 people on screen) keeps the display's
  rate (frames 8 ms apart at the median, 17 ms at the 95th percentile, headless Chromium).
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
  surface. The colours of a colouring are probes of the same kind ([Colours](#colours)); the
  legend and the cards show a sample with the class of the probe, so the canvas and the page
  cannot disagree.

## Tests

- `coloring.test.ts`: a colour per faculty by size and the count of its people, the faculties
  beyond the palette together and the people without a group apart, the colour of a faculty kept
  when the people nobody is linked to come and go, the order of the legend, the steps of the
  courses, a course outside the scale, the clusters (a faculty of the others is its own, a person
  without a group has none), the values of `color`, the line of a card.
- `model.test.ts`: the group of a user and whether anybody has one, friends and requests sent and got per user and the totals, dropped links, the
  name of a user without one, who is on screen with and without the people nobody is linked to,
  the direction of a request, the search by words of the name, by `е` for `ё`, by the start of the
  ISU, its order and limit.
- `layout.test.ts`: the layout comes to rest with nobody on top of anybody, is the same every time,
  sizes a dot by the friends, keeps the places of the people who stay and starts the rest around
  them, holds and releases a dragged dot, gathers the people of a cluster while a link stays less
  than twice as long, moves to the clusters and back without a jump, leaves the people of no
  cluster to their friends, ignores clusters listed for other people.
- `scene.test.ts`, on a layout at rest: the whole network in view with room around it, the dot
  under a point, a click that picks and a click on the picked person that opens, the camera left
  alone by such a pick, a click with a modifier, a tap, a click on empty space, dragging a
  person, dragging the background, a press that barely moves, the wheel about the pointer and its
  limits in and out, the zoom buttons and `Показать всё`, a pinch, the highlight of the hovered
  person and their neighbours, a picked person in view with their whole circle on a wide and on a
  narrow canvas, a picked person nobody is linked to, a person who is not on screen, no motion on
  request, the pick and the places kept when the people change, the people of a shade lit for
  the legend, the person under the pointer over that light and the light over the pick, a
  colouring made for other people dropped, the clusters handed to the layout with the whole
  picture or the picked person kept in view, the new arrangement at once without motion, new
  people laid out by the clusters that come with them.
- `FriendsGraphPage.test.tsx`, through the whole app: the count of what is drawn and the legend,
  the navigation item, the switch and its place in the address, the search by name and by ISU, the
  direction of a request, the offer before typing, a search without matches, a person from the
  address, a person without a name, an unknown ISU in the address with its toast, the name under the mouse, a click that picks and a second
  one that opens the card, the way back to the picked person, a click on empty space, a drag that
  opens nobody, no colours while Backend names no groups, the colour switch with its place in
  the address and the legend of each mode, a colouring from the address and an unknown one, where
  the picked person and the person under the mouse study, the light of a legend entry until the
  next click or pick, full screen through the page's own mode with the toolbar inside and the way
  back by the button and by Esc, the browser's full screen where it has one, both empty states,
  one request for everything, a failure with a retry, no access for a moderator. jsdom lays nothing out and draws
  nothing: the tests give the canvas a size and find a dot by moving the mouse over it.

Synthetic people and the Backend stand-in are in `src/app/test/graph.ts` (`graphUserOf`, `graphOf`,
`graphBackend`, `mockGraph`, and `networkOver`, which invents a repeatable network over a list of
users). The demo graph is in `src/app/test/demo/admin.ts`: a network invented over the users of the
demo list, classmates of one group first, then people of their course of the faculty, then of the
faculty, so a dot opens a card that exists; the card counts its friends from the same network, and
so do the friendships and the people with friends of the demo Статистика. The demo sends the
`group` Backend does not send yet (the first group of the user's card): 13 faculties of very
different sizes, courses 1 to 6 (a master's group counts on from the fourth), one user in
twenty-five without a group. `demo/admin.test.ts` checks that this stays enough to judge a
colouring on.

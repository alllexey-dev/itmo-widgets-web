import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { adminUserOf, mockUsers } from '../../test/admin';
import { graphOf, graphUserOf, mockGraph } from '../../test/graph';
import { findToast, renderApp } from '../../test/render';
import { fail, mockSession, ok, server, userOf } from '../../test/server';

const anna = graphUserOf(500001, 'Анна Смирнова');
const boris = graphUserOf(500002, 'Борис Ковалёв');
const vera = graphUserOf(500003, 'Вера Лебедева');
const gleb = graphUserOf(500004, 'Глеб Орлов');
const nameless = graphUserOf(500005, '');

/**
 * Анна is friends with Борис and Вера; Глеб, who has no friends, asked Анна; nobody is linked to
 * the one without a name.
 */
const graph = graphOf(
  [anna, boris, vera, gleb, nameless],
  [
    [anna.isu, boris.isu],
    [anna.isu, vera.isu],
  ],
  [[gleb.isu, anna.isu]],
);

const P3212 = { name: 'P3212', course: 2, facultyShortName: 'ФПИиКТ' };
const M3105 = { name: 'M3105', course: 1, facultyShortName: 'ФИТиП' };

/**
 * The same people and links as a Backend that names groups sends them: Анна and Борис are
 * classmates, Вера and the one without a name are of another faculty and course, Глеб has no group.
 */
const studying = graphOf(
  [
    graphUserOf(anna.isu, anna.name, null, P3212),
    graphUserOf(boris.isu, boris.name, null, P3212),
    graphUserOf(vera.isu, vera.name, null, M3105),
    graphUserOf(gleb.isu, gleb.name, null, null),
    graphUserOf(nameless.isu, nameless.name, null, M3105),
  ],
  [
    [anna.isu, boris.isu],
    [anna.isu, vera.isu],
  ],
  [[gleb.isu, anna.isu]],
);

const picture = () => screen.findByRole('img', { name: /^Граф друзей:/ });
const colors = () => screen.getByRole('radiogroup', { name: 'Цвет точек' });
const colorBy = (name: string) => within(colors()).getByRole('radio', { name });
/** What the legend of the colours says, an entry per colour: `ФПИиКТ2`. */
const shades = (name: string) =>
  within(screen.getByRole('list', { name }))
    .getAllByRole('button')
    .map((entry) => entry.textContent);
const search = () => screen.getByRole('combobox', { name: 'Найти человека' });
const lonely = () => screen.getByRole('switch', { name: /Показывать людей без друзей и заявок/ });

/** The card of the picked person over the graph. */
const picked = () => screen.findByRole('region', { name: 'Выбранный человек' });

afterEach(() => {
  vi.restoreAllMocks();
});

/** jsdom lays nothing out: gives the graph a canvas of 600 by 400 to draw and hit-test on. */
function mockCanvasSize() {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400);
}

/** Who the graph names in its corner while the mouse is over a dot. */
const hovered = () => screen.queryByRole('note', { name: 'Под указателем' });

/** Moves the mouse over the canvas until it is over the dot of [name]; returns where that is. */
function findDot(canvas: HTMLElement, name: string): { clientX: number; clientY: number } {
  for (let clientY = 4; clientY < 400; clientY += 6) {
    for (let clientX = 4; clientX < 600; clientX += 6) {
      fireEvent.pointerMove(canvas, { clientX, clientY });
      if (hovered()?.textContent.startsWith(name)) return { clientX, clientY };
    }
  }
  throw new Error(`No dot of ${name} on the canvas`);
}

describe('FriendsGraphPage', () => {
  it('draws everybody with a friend or a request and says how many', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);

    renderApp('/admin/graph');

    expect(await screen.findByRole('heading', { name: 'Граф друзей', level: 1 })).toBeVisible();
    expect(await picture()).toHaveAccessibleName('Граф друзей: 4 человека · 2 дружбы · 1 заявка');
    expect(screen.getByText('4 человека · 2 дружбы · 1 заявка')).toBeVisible();
    expect(lonely()).not.toBeChecked();
    expect(lonely()).toHaveAccessibleName('Показывать людей без друзей и заявок (1)');
    const legend = within(screen.getByRole('list', { name: 'Обозначения' }));
    expect(legend.getByText('Дружба')).toBeVisible();
    expect(legend.getByText('Заявка, стрелка к адресату')).toBeVisible();
  });

  it('is in the navigation of an administrator', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);

    renderApp('/admin/graph');

    await picture();
    const navigation = within(screen.getByRole('navigation', { name: 'Боковая навигация' }));
    expect(navigation.getByRole('link', { name: 'Граф друзей' })).toHaveAttribute(
      'href',
      '/app/admin/graph',
    );
  });

  it('adds the people nobody is linked to on request, kept in the address', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);
    renderApp('/admin/graph');
    await picture();

    await userEvent.click(lonely());

    expect(await picture()).toHaveAccessibleName('Граф друзей: 5 человек · 2 дружбы · 1 заявка');
    expect(location.search).toBe('?all=1');

    await userEvent.click(lonely());

    expect(await picture()).toHaveAccessibleName('Граф друзей: 4 человека · 2 дружбы · 1 заявка');
    expect(location.search).toBe('');
  });

  it('finds a person by name and shows who it is with the way to the card', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);
    renderApp('/admin/graph');
    await picture();

    await userEvent.type(search(), 'ковалев');
    await userEvent.click(await screen.findByRole('option', { name: /Борис Ковалёв/ }));

    const card = within(await picked());
    expect(card.getByText('Борис Ковалёв')).toBeVisible();
    expect(card.getByText('ИСУ 500002 · 1 друг')).toBeVisible();
    expect(card.getByRole('link', { name: 'Открыть карточку' })).toHaveAttribute(
      'href',
      '/app/admin/users/500002',
    );
    expect(location.search).toBe('?isu=500002');
  });

  it('offers the best connected people before anything is typed', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);
    renderApp('/admin/graph');
    await picture();

    await userEvent.click(search());

    const options = await screen.findAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual([
      expect.stringContaining('Анна Смирнова'),
      expect.stringContaining('Борис Ковалёв'),
      expect.stringContaining('Вера Лебедева'),
    ]);
    expect(options[0]).toHaveTextContent('ИСУ 500001 · 2 друга · 1 входящая заявка');
  });

  it('says which way a request of the found person goes', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);
    renderApp('/admin/graph');
    await picture();

    await userEvent.type(search(), '500004');
    await userEvent.click(await screen.findByRole('option', { name: /Глеб Орлов/ }));

    expect(
      within(await picked()).getByText('ИСУ 500004 · нет друзей · 1 исходящая заявка'),
    ).toBeVisible();
    expect(lonely()).not.toBeChecked();
    expect(location.search).toBe('?isu=500004');
  });

  it('shows everybody when nobody is linked to the person found by ISU', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);
    renderApp('/admin/graph');
    await picture();

    await userEvent.type(search(), '500005');
    await userEvent.click(await screen.findByRole('option', { name: /ИСУ 500005/ }));

    expect(within(await picked()).getByText('ИСУ 500005 · нет друзей')).toBeVisible();
    expect(lonely()).toBeChecked();
    expect(await picture()).toHaveAccessibleName('Граф друзей: 5 человек · 2 дружбы · 1 заявка');
    expect(location.search).toBe('?isu=500005&all=1');
  });

  it('says when nobody matches the search', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);
    renderApp('/admin/graph');
    await picture();

    await userEvent.type(search(), 'зинаида');

    expect(await screen.findByText('Никого не нашли')).toBeVisible();
  });

  it('opens on the person of the address and lets the pick go', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);

    renderApp('/admin/graph?isu=500003');

    const card = within(await picked());
    expect(card.getByText('Вера Лебедева')).toBeVisible();

    await userEvent.click(card.getByRole('button', { name: 'Очистить выбор' }));

    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Выбранный человек' })).not.toBeInTheDocument(),
    );
    expect(location.search).toBe('');
  });

  it('names a person without a name by the ISU and shows them with everybody', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);

    renderApp('/admin/graph?isu=500005');

    const card = within(await picked());
    expect(card.getByText('ИСУ 500005')).toBeVisible();
    expect(card.getByText('ИСУ 500005 · нет друзей')).toBeVisible();
    expect(lonely()).toBeChecked();

    await userEvent.click(lonely());

    await waitFor(() => expect(location.search).toBe(''));
    expect(screen.queryByRole('region', { name: 'Выбранный человек' })).not.toBeInTheDocument();
  });

  it('says that a person of the address is not in the graph and forgets them', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);

    renderApp('/admin/graph?isu=599999');

    expect(await findToast('Такого человека в графе нет')).toBeInTheDocument();
    expect(await picture()).toHaveAccessibleName('Граф друзей: 4 человека · 2 дружбы · 1 заявка');
    expect(screen.queryByRole('region', { name: 'Выбранный человек' })).not.toBeInTheDocument();
    expect(location.search).toBe('');
  });

  it('names the person under the mouse, picks them on a click and opens their card on the next', async () => {
    mockCanvasSize();
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);
    mockUsers([adminUserOf({ isu: boris.isu, name: boris.name })]);
    renderApp('/admin/graph');
    const canvas = await picture();

    const at = findDot(canvas, 'Борис Ковалёв');

    expect(hovered()).toHaveTextContent('ИСУ 500002 · 1 друг');

    fireEvent.pointerDown(canvas, { ...at, pointerId: 1 });
    fireEvent.pointerUp(canvas, { ...at, pointerId: 1 });

    expect(within(await picked()).getByText('Борис Ковалёв')).toBeVisible();
    expect(location.pathname).toBe('/app/admin/graph');
    expect(location.search).toBe('?isu=500002');
    // The card of the picked person says it all: the corner does not repeat it.
    expect(hovered()).not.toBeInTheDocument();

    fireEvent.pointerDown(canvas, { ...at, pointerId: 1 });
    fireEvent.pointerUp(canvas, { ...at, pointerId: 1 });

    expect(
      await screen.findByRole('heading', { name: 'Борис Ковалёв', level: 1 }),
    ).toBeInTheDocument();
    expect(location.pathname).toBe('/app/admin/users/500002');
  });

  it('keeps the person opened from the graph picked on the way back', async () => {
    mockCanvasSize();
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);
    mockUsers([adminUserOf({ isu: boris.isu, name: boris.name })]);
    renderApp('/admin/graph');
    const canvas = await picture();
    const at = findDot(canvas, 'Борис Ковалёв');
    fireEvent.pointerDown(canvas, { ...at, pointerId: 1 });
    fireEvent.pointerUp(canvas, { ...at, pointerId: 1 });
    await picked();
    fireEvent.pointerDown(canvas, { ...at, pointerId: 1 });
    fireEvent.pointerUp(canvas, { ...at, pointerId: 1 });
    await screen.findByRole('heading', { name: 'Борис Ковалёв', level: 1 });

    history.back();

    expect(within(await picked()).getByText('Борис Ковалёв')).toBeVisible();
    expect(location.search).toBe('?isu=500002');
  });

  it('picks nobody on a click in empty space', async () => {
    mockCanvasSize();
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);
    renderApp('/admin/graph?isu=500003');
    const canvas = await picture();
    await picked();

    fireEvent.pointerDown(canvas, { clientX: 3, clientY: 3, pointerId: 1 });
    fireEvent.pointerUp(canvas, { clientX: 3, clientY: 3, pointerId: 1 });

    await waitFor(() => expect(location.search).toBe(''));
    expect(screen.queryByRole('region', { name: 'Выбранный человек' })).not.toBeInTheDocument();
  });

  it('does not open a person who was dragged', async () => {
    mockCanvasSize();
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);
    renderApp('/admin/graph');
    const canvas = await picture();
    const at = findDot(canvas, 'Вера Лебедева');

    fireEvent.pointerDown(canvas, { ...at, pointerId: 1 });
    fireEvent.pointerMove(canvas, {
      clientX: at.clientX + 40,
      clientY: at.clientY + 30,
      pointerId: 1,
    });
    fireEvent.pointerUp(canvas, {
      clientX: at.clientX + 40,
      clientY: at.clientY + 30,
      pointerId: 1,
    });

    expect(location.pathname).toBe('/app/admin/graph');
    expect(location.search).toBe('');
  });

  it('has no colours to offer while Backend names no groups', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graph);

    renderApp('/admin/graph?color=faculty&isu=500002');

    const card = within(await picked());
    expect(card.getByText('ИСУ 500002 · 1 друг')).toBeVisible();
    expect(card.queryByText(/Без группы|курс/)).not.toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: 'Цвет точек' })).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Факультеты' })).not.toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Обозначения' })).toBeVisible();
  });

  it('colours the people by faculty or by course on request, kept in the address', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(studying);
    renderApp('/admin/graph');
    await picture();

    expect(within(colors()).getAllByRole('radio')).toHaveLength(3);
    expect(colorBy('Без цвета')).toBeChecked();
    expect(screen.queryByRole('list', { name: 'Факультеты' })).not.toBeInTheDocument();

    await userEvent.click(colorBy('Факультеты'));

    expect(location.search).toBe('?color=faculty');
    expect(colorBy('Факультеты')).toBeChecked();
    // Whoever is on screen: the one nobody is linked to is not counted until they are shown.
    expect(shades('Факультеты')).toEqual(['ФПИиКТ2', 'ФИТиП1', 'Без группы1']);

    await userEvent.click(lonely());

    expect(shades('Факультеты')).toEqual(['ФИТиП2', 'ФПИиКТ2', 'Без группы1']);
    expect(location.search).toBe('?color=faculty&all=1');

    await userEvent.click(colorBy('Курсы'));

    expect(location.search).toBe('?color=course&all=1');
    expect(shades('Курсы')).toEqual(['1 курс2', '2 курс2', 'Без группы1']);
    expect(screen.queryByRole('list', { name: 'Факультеты' })).not.toBeInTheDocument();

    await userEvent.click(colorBy('Без цвета'));

    expect(location.search).toBe('?all=1');
    expect(screen.queryByRole('list', { name: 'Курсы' })).not.toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Обозначения' })).toBeVisible();
  });

  it('opens with the colouring of the address and ignores one it does not know', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(studying);

    const { unmount } = renderApp('/admin/graph?color=course');

    await picture();
    expect(colorBy('Курсы')).toBeChecked();
    expect(shades('Курсы')).toEqual(['1 курс1', '2 курс2', 'Без группы1']);
    unmount();

    renderApp('/admin/graph?color=group');

    await picture();
    expect(colorBy('Без цвета')).toBeChecked();
  });

  it('says where the picked person and the person under the mouse study, in any colouring', async () => {
    mockCanvasSize();
    mockSession(userOf(['ADMIN']));
    mockGraph(studying);
    renderApp('/admin/graph?isu=500004');
    const canvas = await picture();

    expect(within(await picked()).getByText('Без группы')).toBeVisible();

    findDot(canvas, 'Вера Лебедева');

    expect(hovered()).toHaveTextContent('ФИТиП · 1 курс · M3105');

    await userEvent.click(colorBy('Факультеты'));
    await userEvent.type(search(), '{Backspace}ковалев');
    await userEvent.click(await screen.findByRole('option', { name: /Борис Ковалёв/ }));

    expect(within(await picked()).getByText('ФПИиКТ · 2 курс · P3212')).toBeVisible();
  });

  it('keeps a light on the people of a legend entry until it is clicked again or somebody is picked', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(studying);
    renderApp('/admin/graph?color=faculty');
    await picture();
    const entry = (name: RegExp) =>
      within(screen.getByRole('list', { name: 'Факультеты' })).getByRole('button', { name });

    await userEvent.click(entry(/ФПИиКТ/));

    expect(entry(/ФПИиКТ/)).toHaveAttribute('aria-pressed', 'true');
    expect(entry(/ФИТиП/)).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(entry(/ФИТиП/));

    expect(entry(/ФПИиКТ/)).toHaveAttribute('aria-pressed', 'false');
    expect(entry(/ФИТиП/)).toHaveAttribute('aria-pressed', 'true');

    await userEvent.click(entry(/ФИТиП/));

    expect(entry(/ФИТиП/)).toHaveAttribute('aria-pressed', 'false');

    await userEvent.click(entry(/Без группы/));
    await userEvent.type(search(), 'вера');
    await userEvent.click(await screen.findByRole('option', { name: /Вера Лебедева/ }));

    await picked();
    expect(entry(/Без группы/)).toHaveAttribute('aria-pressed', 'false');
  });

  it('fills the screen on request and returns on the same button or on Esc', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(studying);
    renderApp('/admin/graph?color=faculty');
    const canvas = await picture();
    const whole = () => canvas.closest('.fg-root');
    // jsdom, like an iPhone, has no full screen for an element: the page fills the viewport itself.
    expect(whole()).not.toHaveAttribute('data-full');

    await userEvent.click(screen.getByRole('button', { name: 'На весь экран' }));

    expect(whole()).toHaveAttribute('data-full', 'css');
    // What the graph is used with comes along.
    const inside = within(whole() as HTMLElement);
    expect(inside.getByRole('combobox', { name: 'Найти человека' })).toBeVisible();
    expect(inside.getByRole('radiogroup', { name: 'Цвет точек' })).toBeVisible();
    expect(inside.getByRole('list', { name: 'Факультеты' })).toBeVisible();
    expect(inside.getByRole('button', { name: 'Приблизить' })).toBeVisible();

    await userEvent.click(screen.getByRole('button', { name: 'Выйти из полноэкранного режима' }));

    expect(whole()).not.toHaveAttribute('data-full');

    await userEvent.click(screen.getByRole('button', { name: 'На весь экран' }));
    await userEvent.keyboard('{Escape}');

    expect(whole()).not.toHaveAttribute('data-full');
    expect(screen.getByRole('button', { name: 'На весь экран' })).toBeVisible();
  });

  it('asks the browser for its own full screen where it has one', async () => {
    let shown: Element | null = null;
    const change = (element: Element | null) => {
      shown = element;
      document.dispatchEvent(new Event('fullscreenchange'));
      return Promise.resolve();
    };
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => shown });
    HTMLElement.prototype.requestFullscreen = function request(this: HTMLElement) {
      return change(this);
    };
    document.exitFullscreen = () => change(null);
    try {
      mockSession(userOf(['ADMIN']));
      mockGraph(graph);
      renderApp('/admin/graph');
      const canvas = await picture();
      const whole = () => canvas.closest('.fg-root');

      await userEvent.click(screen.getByRole('button', { name: 'На весь экран' }));

      expect(shown).toBe(whole());
      expect(whole()).toHaveAttribute('data-full', 'native');

      await userEvent.click(screen.getByRole('button', { name: 'Выйти из полноэкранного режима' }));

      expect(shown).toBeNull();
      expect(whole()).not.toHaveAttribute('data-full');

      await userEvent.click(screen.getByRole('button', { name: 'На весь экран' }));
      // The browser leaves its full screen itself on Esc and says so.
      await waitFor(() => expect(whole()).toHaveAttribute('data-full', 'native'));
      await change(null);

      await waitFor(() => expect(whole()).not.toHaveAttribute('data-full'));
    } finally {
      Reflect.deleteProperty(HTMLElement.prototype, 'requestFullscreen');
      Reflect.deleteProperty(document, 'exitFullscreen');
      Reflect.deleteProperty(document, 'fullscreenElement');
    }
  });

  it('offers to show everybody when there are no friendships and no requests yet', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graphOf([anna, boris]));
    renderApp('/admin/graph');

    expect(await screen.findByText('Пока никто не подружился')).toBeVisible();

    await userEvent.click(screen.getByRole('button', { name: 'Показать всех' }));

    expect(await picture()).toHaveAccessibleName('Граф друзей: 2 человека · 0 дружб');
    expect(lonely()).toBeChecked();
  });

  it('says when there is nobody at all', async () => {
    mockSession(userOf(['ADMIN']));
    mockGraph(graphOf([]));

    renderApp('/admin/graph');

    expect(await screen.findByText('Пользователей пока нет')).toBeVisible();
  });

  it('reads the graph in one request', async () => {
    mockSession(userOf(['ADMIN']));
    const backend = mockGraph(graph);
    renderApp('/admin/graph');
    await picture();

    await userEvent.click(lonely());
    await userEvent.type(search(), 'вера');

    expect(backend.reads()).toBe(1);
  });

  it('offers to try again when the graph does not load', async () => {
    mockSession(userOf(['ADMIN']));
    let isDown = true;
    server.use(
      http.get('*/api/admin/friends/graph', () => (isDown ? fail(500, 'internal') : ok(graph))),
    );
    renderApp('/admin/graph');

    expect(await screen.findByText('Не удалось загрузить граф')).toBeVisible();

    isDown = false;
    await userEvent.click(screen.getByRole('button', { name: 'Повторить' }));

    expect(await picture()).toBeInTheDocument();
  });

  it('is closed to a moderator without a request', async () => {
    mockSession(userOf(['MODERATOR']));
    const backend = mockGraph(graph);

    renderApp('/admin/graph');

    expect(await screen.findByText('Нет доступа')).toBeVisible();
    expect(backend.reads()).toBe(0);
  });
});

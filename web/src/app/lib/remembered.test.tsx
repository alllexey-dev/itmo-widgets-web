import { screen, waitFor } from '@testing-library/react';
import { delay, http } from 'msw';
import { describe, expect, it } from 'vitest';
import { resetNavForTests, startVisit } from '../../../frame/src/nav';
import { sportBackend } from '../test/account';
import { fail, mockChallenges, mockClaim, mockSession, ok, server, userOf } from '../test/server';
import { renderApp } from '../test/render';
import { mockHomeSources, profileOf, socialBackend } from '../test/student';

const KEY = 'iw-cabinet';
const kept = () => sessionStorage.getItem(KEY);

/** Friends open and answered, then the browser goes to another service. */
async function visitFriendsAndLeave(roles: Parameters<typeof userOf>[0] = []) {
  const user = userOf(roles);
  mockSession(user);
  mockHomeSources();
  server.use(
    ...sportBackend([]).handlers,
    ...socialBackend([{ profile: profileOf(400002, 'Тимур Абдуллаев') }]).handlers,
  );
  server.use(
    http.get('*/api/nav', () => ok({ user: { isu: user.isu, name: user.name }, services: [] })),
  );
  const page = renderApp('/friends');
  await screen.findByRole('heading', { name: 'Друзья' });
  await waitFor(() => expect(sessionStorage.getItem('iw-nav')).not.toBeNull());
  await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeNull());
  dispatchEvent(new Event('pagehide'));
  page.unmount();
  resetNavForTests();
}

/** Whether the page shows within the time its lazy chunk needs. */
const isDrawn = () =>
  screen.findByRole('heading', { name: 'Друзья' }, { timeout: 300 }).then(
    () => true,
    () => false,
  );

describe('the cabinet opened again in the same tab', () => {
  it('shows the last answers before Backend says anything', async () => {
    await visitFriendsAndLeave();
    server.use(http.get('*/api/client/me', () => delay('infinite')));

    renderApp('/friends');

    expect(await isDrawn()).toBe(true);
    expect(kept()).toBeNull();
  });

  it('forgets them after a sign-in or a sign-out in another tab', async () => {
    await visitFriendsAndLeave();
    startVisit();
    server.use(http.get('*/api/client/me', () => delay('infinite')));

    renderApp('/friends');

    expect(await isDrawn()).toBe(false);
  });

  it('does not show them to somebody else', async () => {
    await visitFriendsAndLeave();
    sessionStorage.setItem(
      'iw-nav',
      JSON.stringify({ user: { isu: 499999, name: 'Другой' }, services: [] }),
    );
    server.use(http.get('*/api/client/me', () => delay('infinite')));

    renderApp('/friends');

    expect(await isDrawn()).toBe(false);
  });

  it('goes to the login page when the session is gone by now', async () => {
    await visitFriendsAndLeave();
    server.use(http.get('*/api/*', () => fail(401, 'unauthorized')));
    mockChallenges('ABCDEFGH');
    mockClaim();

    renderApp('/friends');

    expect(await screen.findByRole('img', { name: 'QR-код для входа' })).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(kept()).toBeNull();
  });

  it('never keeps what staff see', async () => {
    await visitFriendsAndLeave(['ADMIN']);

    expect(kept()).toContain('/api/friends');
    expect(kept()).not.toMatch(/\/api\/(admin|moderation)/);
  });
});

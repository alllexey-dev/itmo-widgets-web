import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useNavigate } from 'react-router';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { server } from '../test/server';
import { useFreshBuild } from './freshBuild';

const page = (entry: string) =>
  `<html><head><script type="module" crossorigin src="${entry}"></script></head></html>`;

/** What the site serves now. */
let deployed = '/app/assets/index-old.js';
const reload = vi.fn();

function Sections() {
  useFreshBuild(reload);
  const navigate = useNavigate();
  return (
    <>
      <button onClick={() => void navigate('/friends')}>Друзья</button>
      <button onClick={() => void navigate('/friends?tab=requests')}>Заявки</button>
    </>
  );
}

function open() {
  render(
    <MemoryRouter initialEntries={['/friends']}>
      <Sections />
    </MemoryRouter>,
  );
}

const open5Minutes = () => act(() => vi.advanceTimersByTimeAsync(5 * 60_000 + 1_000));

describe('useFreshBuild', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    reload.mockClear();
    deployed = '/app/assets/index-old.js';
    const script = document.createElement('script');
    script.type = 'module';
    script.setAttribute('src', '/app/assets/index-old.js');
    document.head.append(script);
    server.use(http.get('*/app/', () => HttpResponse.html(page(deployed))));
  });

  afterEach(() => {
    vi.useRealTimers();
    document.head.querySelectorAll('script').forEach((script) => script.remove());
  });

  it('loads the document on the next section after a deploy, not before', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Sections />
      </MemoryRouter>,
    );
    deployed = '/app/assets/index-new.js';
    await open5Minutes();
    expect(reload).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Друзья' }));

    expect(reload).toHaveBeenCalledOnce();
  });

  it('stays while only the query changes', async () => {
    open();
    deployed = '/app/assets/index-new.js';
    await open5Minutes();

    await userEvent.click(screen.getByRole('button', { name: 'Заявки' }));

    expect(reload).not.toHaveBeenCalled();
  });

  it('moves on without a reload while the build is the same', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Sections />
      </MemoryRouter>,
    );
    await open5Minutes();

    await userEvent.click(screen.getByRole('button', { name: 'Друзья' }));

    expect(reload).not.toHaveBeenCalled();
  });
});

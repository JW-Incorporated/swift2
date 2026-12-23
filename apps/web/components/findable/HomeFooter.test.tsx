// @vitest-environment jsdom
import type {} from '@testing-library/jest-dom/vitest';
import { act, cleanup, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ERAS } from '@swift2/experience';

import { renderWithReader } from '@/lib/longlive/render-with-reader';
import { AppProvider, useAppActions } from '@/lib/longlive/store';
import { TestHostProvider } from '@/lib/test-host';
import { HomeFooter } from './HomeFooter';

let actions!: ReturnType<typeof useAppActions>;
function Probe() {
  actions = useAppActions();
  return null;
}

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 30))));

function mount() {
  renderWithReader(
    <TestHostProvider>
      <AppProvider>
        <Probe />
        <HomeFooter />
      </AppProvider>
    </TestHostProvider>,
  );
}

afterEach(async () => {
  cleanup();
  await settle();
});

describe('HomeFooter (the crawl path from / to the era pages)', () => {
  it('links to every era page, newest first, on the era stream', async () => {
    mount();
    await settle();
    const links = within(screen.getByRole('navigation', { name: 'Eras' })).getAllByRole('link');
    expect(links.map((a) => a.getAttribute('href'))).toEqual(
      [...ERAS].reverse().map((era) => `/era/${era.id}`),
    );
    expect(links.map((a) => a.textContent)).toEqual(
      [...ERAS].reverse().map((era) => era.shortName),
    );
  });

  it('links On This Day and the daily game from the era stream, above the eras', async () => {
    mount();
    await settle();
    const more = screen.getByRole('navigation', { name: 'More pages' });
    const links = within(more).getAllByRole('link');
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/on-this-day', '/daily']);
    expect(links[0]).toHaveTextContent('On this day in Taylor Swift history');
    expect(links[1]).toHaveTextContent('Long Story Short, the daily game');
    expect(
      more.compareDocumentPosition(screen.getByRole('navigation', { name: 'Eras' })) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    act(() => actions.setMode('threads'));
    await settle();
    expect(screen.queryByRole('navigation', { name: 'More pages' })).toBeNull();
  });

  it('keeps the shared footer (disclaimer and legal links) around the row', async () => {
    mount();
    await settle();
    expect(screen.getByRole('navigation', { name: 'Legal' })).toBeInTheDocument();
    expect(screen.getByText(/Not affiliated with/)).toBeInTheDocument();
  });

  it('shows the plain shared footer on the other surfaces, which the parity gate compares with the app', async () => {
    mount();
    await settle();
    act(() => actions.setMode('threads'));
    await settle();
    expect(screen.queryByRole('navigation', { name: 'Eras' })).toBeNull();
    expect(screen.queryByRole('link', { name: /the daily game/ })).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Legal' })).toBeInTheDocument();
  });
});

// @vitest-environment jsdom
import { createElement } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@swift2/content-enrichment', () => ({ merchProductJsonLd: () => ({}) }));
vi.mock('@swift2/ui', () => ({
  useReader: () => ({ getContentItem: () => undefined }),
  useHost: () => ({
    env: {},
    Image: (props: { src: string }) => createElement('img', { src: props.src, alt: '' }),
  }),
}));
vi.mock('../store', () => ({ useAppActions: () => ({ openItem: () => undefined }) }));
vi.mock('../moment/lib/shop', () => ({
  AMAZON_DISCLOSURE: '',
  SHOP_DISCLOSURE: '',
  createHostShopLinkRenderer: () => ({
    forMerchItem: () => ({ href: 'https://shop.example/x', isAffiliate: false }),
    forMerch: () => ({ href: 'https://other.example/y', isAffiliate: false }),
    isAmazonMerchItem: () => false,
    isAmazonMerch: () => false,
  }),
}));

import { MerchCard } from './MerchCard';

afterEach(cleanup);

// WCAG 2.5.3: the shop link's accessible name contains its visible "Shop it · {price}".
describe('MerchCard shop link accessible name', () => {
  it('starts with the visible text and keeps brand, item and stock context', () => {
    const item = {
      category: 'official-store',
      brand: 'Acme',
      item: 'Tour Hoodie',
      price: '$55',
      inStock: true,
    } as never;
    render(createElement('ul', null, createElement(MerchCard, { item })));
    const link = screen.getByRole('link', { name: /^Shop it · \$55/ });
    expect(link.hasAttribute('aria-label')).toBe(false);
    expect(link.textContent).toContain('Acme Tour Hoodie');
    expect(link.getAttribute('href')).toBe('https://shop.example/x');
    expect(link.getAttribute('rel')).toBe('nofollow sponsored noopener noreferrer');
  });
});

describe('MerchCard sold-out state', () => {
  const soldOut = {
    category: 'official-store',
    brand: 'Acme',
    item: 'Tour Hoodie',
    price: '$55',
    inStock: false,
    imageUrl: 'https://img.example/a.jpg',
    altListing: { retailer: 'Other', url: 'https://other.example/y' },
  } as never;

  it('renders no anchor at all and a non-interactive Sold out state', () => {
    const { container } = render(createElement('ul', null, createElement(MerchCard, { item: soldOut })));
    expect(container.querySelectorAll('a')).toHaveLength(0);
    expect(screen.queryByRole('link')).toBeNull();
    expect(container.textContent).toContain('Sold out');
    expect(container.textContent).not.toContain('Shop it');
    expect(container.textContent).not.toContain('Also at');
  });

  it('keeps the shop link for an in-stock item', () => {
    const inStock = { ...(soldOut as object), inStock: true } as never;
    const { container } = render(createElement('ul', null, createElement(MerchCard, { item: inStock })));
    expect(container.querySelector('a[href="https://shop.example/x"]')).not.toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { homeSection } from '../support/home.ts';
import { renderSection, type SectionInput } from '../support/sections.ts';
import { squish } from '../support/theme.ts';

const band = async (input: SectionInput) => squish(await renderSection('team-band', input));

describe('team band on the home page', () => {
  it('shows the eyebrow, heading and checklist on the dark panel', async () => {
    const html = await homeSection('team_band');
    expect(html).toContain('<p class="eyebrow team-band__eyebrow">For restaurants, hotels and caterers</p>');
    expect(html).toContain('<h2 class="heading team-band__heading">Give your whole team their own store.</h2>');
    expect(html.match(/<li class="team-band__item"/g)).toHaveLength(3);
    expect(html).toContain('stroke-width="2.6"');
    expect(html).toContain('</svg> One monthly invoice, with every order on it</li>');
  });

  it('links to the team store page and the staff sign-in', async () => {
    const html = await homeSection('team_band');
    expect(html).toContain(
      '<div class="team-band__actions"><a href="/pages/for-teams" class="button button--cream">Set up a team store</a><a href="/account/login" class="button button--on-dark team-band__secondary">Sign in as staff</a></div>',
    );
  });

  it('darkens the photo by the chosen amount', async () => {
    const html = await homeSection('team_band');
    expect(html).toMatch(
      /<div class="team-band__image" style="--overlay-opacity: 0\.6"><img src="\/images\/team\.jpg[^>]*alt=""[^>]*loading="lazy"/,
    );
  });

  it('gives the app block a slot that only fills for staff', async () => {
    const guest = await homeSection('team_band');
    expect(guest).toMatch(/<div class="team-band__app"><div id="shopify-block-staff_allowance" [^>]*><\/div><\/div>/);
    const staff = await homeSection('team_band', { customer: 'staff' });
    expect(staff).toContain('<section class="app-allowance app-allowance--card" aria-label="Staff allowance">');
    expect(staff).toContain('<strong>$177</strong><span>left of $650</span>');
  });
});

describe('team band settings', () => {
  it('uses the schema defaults', async () => {
    const html = await band({ settings: { button_link: '/pages/for-teams' }, blocks: [{ type: 'item' }] });
    expect(html).toContain('>For restaurants, hotels and caterers</p>');
    expect(html).toContain('>Give your whole team their own store.</h2>');
    expect(html).toContain('</svg> An allowance per person that resets each quarter</li>');
    expect(html).toContain('<a href="/pages/for-teams" class="button button--cream">Set up a team store</a></div>');
  });

  it('leaves out the photo side when there is no photo and no app block', async () => {
    const html = await band({});
    expect(html).not.toContain('team-band__media');
    expect(html).not.toContain('team-band__list');
    expect(html).not.toContain('team-band__actions');
  });

  it('renders the photo without darkening when the overlay is off', async () => {
    const html = await band({ settings: { image: 'shopify://shop_images/team.jpg', overlay_opacity: 0 } });
    // Shopify prints 0.0 for a float; the preview prints 0. Both turn the overlay off.
    expect(html).toMatch(/<div class="team-band__image" style="--overlay-opacity: 0(\.0)?">/);
    expect(html).not.toContain('team-band__app');
  });

  it('drops the eyebrow when it is empty and escapes the heading', async () => {
    const html = await band({ settings: { eyebrow: '', heading: 'Staff & crew' } });
    expect(html).not.toContain('eyebrow');
    expect(html).toContain('>Staff &amp; crew</h2>');
  });
});

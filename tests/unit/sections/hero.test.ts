import { describe, expect, it } from 'vitest';
import { homeSection } from '../support/home.ts';
import { renderSection, type SectionBlockInput } from '../support/sections.ts';
import { squish } from '../support/theme.ts';

const hero = async (settings: Record<string, unknown> = {}, blocks: SectionBlockInput[] = []) =>
  squish(await renderSection('hero', { settings, blocks }));

describe('hero on the home page', () => {
  it('leads with the eyebrow, the page heading and the text', async () => {
    const html = await homeSection('hero');
    expect(html).toContain('<p class="eyebrow eyebrow--accent">Kitchen workwear and tools</p>');
    expect(html).toContain(
      '<h1 class="heading heading--xl hero__heading">Made for long shifts and busy kitchens.</h1>',
    );
    expect(html).toContain('<p class="hero__text text-muted">Jackets that survive a 60° wash');
  });

  it('links both buttons to the shop and the team store page', async () => {
    const html = await homeSection('hero');
    expect(html).toContain(
      '<div class="hero__actions"><a href="/collections/workwear" class="button button--dark">Shop workwear</a><a href="/pages/for-teams" class="button button--light hero__secondary">Set up a team store</a></div>',
    );
  });

  it('lists the ticks with a check icon', async () => {
    const html = await homeSection('hero');
    expect(html.match(/<li class="hero__tick"/g)).toHaveLength(2);
    expect(html).toContain('<path d="m5 12 5 5 9-10"/></svg> Free 30-day returns</li>');
    expect(html).toContain('Sizes XS to 4XL</li>');
  });

  it('loads the tall photo first and the side photos lazily', async () => {
    const html = await homeSection('hero');
    expect(html).toMatch(
      /hero__photo--main media"><img src="\/images\/hero\.jpg[^>]*loading="eager"[^>]*fetchpriority="high"/,
    );
    const side = html.match(/hero__photo--side media"><img [^>]*>/g) ?? [];
    expect(side).toHaveLength(2);
    for (const image of side) expect(image).toContain('loading="lazy"');
    expect(html).toContain('src="/images/coat.jpg');
    expect(html).toContain('src="/images/knife.jpg');
  });

  it('leaves the app slot empty for guests and shows the team store card to staff', async () => {
    const guest = await homeSection('hero');
    expect(guest).toContain(
      '<div class="hero__app"><div id="shopify-block-team_store" class="shopify-block shopify-app-block"></div></div>',
    );
    const staff = await homeSection('hero', { customer: 'staff' });
    expect(staff).toContain('<span class="app-team-store__label">Team store</span><strong>$177 left to spend</strong>');
  });
});

describe('hero settings', () => {
  it('uses the schema defaults for the copy and buttons', async () => {
    const html = await hero({ button_link: '/collections/all', button_2_link: '/pages/for-teams' });
    expect(html).toContain('>Made for long shifts and busy kitchens.</h1>');
    expect(html).toContain('<a href="/collections/all" class="button button--dark">Shop workwear</a>');
  });

  it('shows a button only when it has both a label and a link', async () => {
    const one = await hero({ button_link: '/collections/all', button_2_label: 'Teams' });
    expect(one).toContain(
      '<div class="hero__actions"><a href="/collections/all" class="button button--dark">Shop workwear</a></div>',
    );
    const none = await hero({ button_label: '', button_link: '/collections/all' });
    expect(none).not.toContain('hero__actions');
  });

  it('drops the eyebrow, the text and the tick list when they are empty', async () => {
    const html = await hero({ eyebrow: '', text: '' });
    expect(html).not.toContain('eyebrow');
    expect(html).not.toContain('hero__text');
    expect(html).not.toContain('hero__ticks');
  });

  it('keeps the photo frames when no photos are chosen, so the layout holds', async () => {
    const html = await hero();
    expect(html.match(/class="hero__photo hero__photo--\w+ media"><\/div>/g)).toHaveLength(3);
    expect(html).not.toContain('<img');
    expect(html).not.toContain('hero__app');
  });

  it('escapes merchant text', async () => {
    const html = await hero({ heading: 'Knives <sharp> & ready' }, [{ type: 'tick', settings: { text: 'A < B' } }]);
    expect(html).toContain('>Knives &lt;sharp&gt; &amp; ready</h1>');
    expect(html).toContain('A &lt; B</li>');
  });
});

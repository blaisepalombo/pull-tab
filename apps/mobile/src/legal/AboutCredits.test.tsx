import { Linking } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ThemeProvider } from '../theme';
import { AboutCredits } from './AboutCredits';
import { OPEN_FOOD_FACTS_LINKS, PHOSPHOR_LINKS } from './links';

const renderAbout = (links: { privacyPolicy: string; terms: string }) =>
  render(
    <ThemeProvider override="paper">
      <AboutCredits links={links} version="1.2.3" />
    </ThemeProvider>,
  );

describe('AboutCredits', () => {
  beforeEach(() => jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined));
  afterEach(() => jest.restoreAllMocks());

  it('credits Open Food Facts with both licenses, the disclaimer and the version', async () => {
    await renderAbout({ privacyPolicy: '', terms: '' });
    expect(screen.getByText('Unofficial. Not affiliated with any brand.')).toBeTruthy();
    expect(screen.getByText(/Open Database License \(ODbL\)/)).toBeTruthy();
    expect(screen.getByText(/\(CC BY-SA\)/)).toBeTruthy();
    expect(screen.getByText('1.2.3')).toBeTruthy();
    fireEvent.press(screen.getByRole('link', { name: 'Open Database License' }));
    expect(Linking.openURL).toHaveBeenCalledWith(OPEN_FOOD_FACTS_LINKS.odbl);
  });

  it('credits Phosphor Icons under the MIT License, with links to both', async () => {
    await renderAbout({ privacyPolicy: '', terms: '' });
    expect(screen.getByText('Icons are from Phosphor Icons, used under the MIT License.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('link', { name: 'Phosphor Icons' }));
    expect(Linking.openURL).toHaveBeenCalledWith(PHOSPHOR_LINKS.site);
    await fireEvent.press(screen.getByRole('link', { name: 'MIT License' }));
    expect(Linking.openURL).toHaveBeenCalledWith(PHOSPHOR_LINKS.license);
  });

  it('says the legal pages are not published while the URLs are empty', async () => {
    await renderAbout({ privacyPolicy: '', terms: '' });
    expect(screen.getByText('The privacy policy and terms of service are not published yet.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Privacy policy' })).toBeNull();
  });

  it('links each legal page once its URL is set', async () => {
    await renderAbout({ privacyPolicy: 'https://example.test/privacy', terms: '' });
    fireEvent.press(screen.getByRole('link', { name: 'Privacy policy' }));
    expect(Linking.openURL).toHaveBeenCalledWith('https://example.test/privacy');
    expect(screen.getByText('The terms of service are not published yet.')).toBeTruthy();
  });
});

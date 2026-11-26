import { fireEvent, render, screen } from '@testing-library/react-native';
import { demoCatalog, demoDrinkId } from '../data/seed/demoCatalog';
import { ThemeProvider } from '../theme';
import { SpecimenCard } from './SpecimenCard';

const drink = demoCatalog.drinks.find((d) => d.id === demoDrinkId(412))!;

describe('SpecimenCard', () => {
  it('names the flavor, muted, and the catalog number for a drink not yet found', async () => {
    await render(
      <ThemeProvider override="paper">
        <SpecimenCard drink={drink} brandName="Halden" logged={false} width={100} onPress={() => undefined} />
      </ThemeProvider>,
    );
    expect(screen.getByText('Glacier Lime')).toBeTruthy();
    expect(screen.getByText('No.0412')).toBeTruthy();
    expect(screen.queryByText('Not yet found')).toBeNull();
    expect(screen.getByRole('button').props.accessibilityLabel).toMatch(/not yet found/);
  });

  it('shows the flavor for a logged drink and opens it on press', async () => {
    const onPress = jest.fn();
    await render(
      <ThemeProvider override="ink">
        <SpecimenCard drink={drink} brandName="Halden" logged width={100} onPress={onPress} />
      </ThemeProvider>,
    );
    await fireEvent.press(screen.getByRole('button'));
    expect(screen.getByText('Glacier Lime')).toBeTruthy();
    expect(onPress).toHaveBeenCalledWith(drink.id);
  });
});

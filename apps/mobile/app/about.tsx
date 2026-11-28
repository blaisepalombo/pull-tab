import { ScrollView } from 'react-native';
import { AboutCredits } from '../src/legal/AboutCredits';
import { space } from '../src/theme';
import { BackButton } from '../src/ui/BackButton';
import { Screen } from '../src/ui/Screen';
import { ScreenHeader } from '../src/ui/ScreenHeader';

/** About & credits, opened from Profile. */
export default function AboutScreen() {
  return (
    <Screen>
      <BackButton />
      <ScrollView contentContainerStyle={{ gap: space.lg, paddingTop: space.xs, paddingBottom: space.xl }}>
        <ScreenHeader title="About & credits" small />
        <AboutCredits />
      </ScrollView>
    </Screen>
  );
}

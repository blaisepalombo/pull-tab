import { largeTextScale } from '@app/shared/tokens';
import { useFontScale } from '../theme/fontScale';
import { ProfileButton } from './ProfileButton';
import { ScreenHeader } from './ScreenHeader';

/**
 * Header for the main tabs: the screen title with the profile avatar at the right.
 * At large text sizes the small aside label ("US SET") is dropped so the title fits.
 */
export function TabHeader({ title, aside }: { title: string; aside?: string }) {
  const large = useFontScale() > largeTextScale;
  return <ScreenHeader title={title} {...(aside && !large ? { aside } : null)} right={<ProfileButton />} />;
}

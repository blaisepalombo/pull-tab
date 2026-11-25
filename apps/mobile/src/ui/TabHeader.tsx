import { ProfileButton } from './ProfileButton';
import { ScreenHeader } from './ScreenHeader';

/** Header for the main tabs: the screen title with the profile avatar at the right. */
export function TabHeader({ title, aside }: { title: string; aside?: string }) {
  return <ScreenHeader title={title} {...(aside ? { aside } : null)} right={<ProfileButton />} />;
}

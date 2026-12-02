import type { ReactNode } from 'react';
import { Linking, View } from 'react-native';
import { space } from '../theme';
import { LinkRow } from '../ui/LinkRow';
import { RuledTable } from '../ui/RuledTable';
import { Text } from '../ui/Text';
import { appVersion, LEGAL_LINKS, OPEN_FOOD_FACTS_LINKS, PHOSPHOR_LINKS } from './links';

const openUrl = (url: string) => () => void Linking.openURL(url).catch(() => undefined);

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: space.xs }}>
      <Text variant="monoLabel" color="textMuted" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

/** The body of About & credits: Open Food Facts attribution (D-07), the icon credit (D-40), the disclaimer, legal links, version. */
export function AboutCredits({ links = LEGAL_LINKS, version = appVersion() }: { links?: typeof LEGAL_LINKS; version?: string }) {
  const legal = [
    { label: 'Privacy policy', url: links.privacyPolicy, missing: 'The privacy policy is not published yet.' },
    { label: 'Terms of service', url: links.terms, missing: 'The terms of service are not published yet.' },
  ];
  const published = legal.filter((l) => l.url.length > 0);
  return (
    <View style={{ gap: space.xl }}>
      <Text variant="body">Unofficial. Not affiliated with any brand.</Text>

      <Section title="Catalog data">
        <Text variant="bodySmall">
          Drink data comes from Open Food Facts, a free database of food products built by its contributors. It is used
          under the Open Database License (ODbL). The colors of each illustrated can are sampled from Open Food Facts
          photos, which are licensed under Creative Commons Attribution-ShareAlike (CC BY-SA).
        </Text>
        <Text variant="bodySmall" color="textMuted">
          Nutrition data may be incomplete or out of date. Check the label on the can.
        </Text>
        <View>
          <LinkRow role="link" label="Open Food Facts" onPress={openUrl(OPEN_FOOD_FACTS_LINKS.site)} />
          <LinkRow role="link" label="Open Database License" onPress={openUrl(OPEN_FOOD_FACTS_LINKS.odbl)} />
          <LinkRow role="link" label="CC BY-SA license" onPress={openUrl(OPEN_FOOD_FACTS_LINKS.ccBySa)} />
        </View>
      </Section>

      <Section title="Icons">
        <Text variant="bodySmall">Icons are from Phosphor Icons, used under the MIT License.</Text>
        <View>
          <LinkRow role="link" label="Phosphor Icons" onPress={openUrl(PHOSPHOR_LINKS.site)} />
          <LinkRow role="link" label="MIT License" onPress={openUrl(PHOSPHOR_LINKS.license)} />
        </View>
      </Section>

      <Section title="Legal">
        {published.length > 0 ? (
          <View>
            {published.map((l) => (
              <LinkRow key={l.label} role="link" label={l.label} onPress={openUrl(l.url)} />
            ))}
          </View>
        ) : null}
        {published.length < legal.length ? (
          <Text variant="bodySmall" color="textMuted">
            {published.length === 0
              ? 'The privacy policy and terms of service are not published yet.'
              : legal.find((l) => !l.url)?.missing}
          </Text>
        ) : null}
      </Section>

      <RuledTable rows={[{ label: 'Version', value: version }]} />
    </View>
  );
}

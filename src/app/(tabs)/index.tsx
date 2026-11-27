import { useMemo, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { Search, ShieldCheck, X } from 'lucide-react-native';
import { CATEGORIES, CATEGORY_SHORT, useCatalog, type MobileTool } from '@/tools/catalog';
import { IconTile, LicenceBanner, PressScale, Reveal, T, tap } from '@/ui';
import { LogoMark, Wordmark } from '@/brand/Logo';
import { NightBackdrop } from '@/brand/Night';
import { cardShadow, FONT, radius, space, useColors, useLayout } from '@/theme';

function ToolCard({ tool, index, width }: { tool: MobileTool; index: number; width: number }) {
  const c = useColors();
  return (
    <Reveal index={index} style={{ width }}>
      <PressScale
        label={tool.name}
        onPress={() => router.push({ pathname: '/tool/[id]', params: { id: tool.id } })}
        style={[{ backgroundColor: c.card, borderRadius: radius.lg, borderWidth: 1, borderColor: c.border, padding: space.md, gap: space.sm, minHeight: 156 }, cardShadow(c)]}
      >
        <IconTile icon={tool.icon} size={42} />
        <T weight="700" size={15} lines={2}>{tool.name}</T>
        <T muted size={12.5} lines={3} style={{ lineHeight: 17 }}>{tool.description}</T>
      </PressScale>
    </Reveal>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <PressScale
      onPress={onPress}
      label={label}
      style={{ paddingHorizontal: 14, height: 36, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: on ? c.text : c.card, borderWidth: 1, borderColor: on ? c.text : c.border }}
    >
      <Text style={{ fontFamily: FONT[on ? '700' : '600'], fontSize: 13, color: on ? c.background : c.text }}>{label}</Text>
    </PressScale>
  );
}

export default function Home() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { columns, content, gutter, width } = useLayout();
  // Card width from the screen: 2 / 3 / 4 columns with a 12 px gap.
  const cardWidth = Math.floor((content - gutter * 2 - space.md * (columns - 1)) / columns);
  const tools = useCatalog();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<string>('all');
  const focused = useIsFocused();

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tools.filter((t) => {
      if (q && !`${t.name} ${t.description}`.toLowerCase().includes(q)) return false;
      if (filter !== 'all') return t.category === filter;
      return true;
    });
  }, [tools, query, filter]);

  const groups = filter === 'all' && !query ? CATEGORIES : [null];

  return (
    <>
    {/* Light status bar icons over the dark hero while this tab is showing. */}
    {focused && <StatusBar style="light" />}
    <ScrollView style={{ flex: 1, backgroundColor: c.background }} contentContainerStyle={{ paddingBottom: 120 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} stickyHeaderIndices={[1]}>
      {/* Night hero, like the website's */}
      <NightBackdrop style={{ paddingTop: insets.top + space.md, paddingHorizontal: (width - content) / 2 + gutter, paddingBottom: space.xxl + space.md, borderBottomLeftRadius: 32, borderBottomRightRadius: 32 }}>
        <Animated.View entering={FadeInDown.duration(500).easing(Easing.bezier(0.22, 1, 0.36, 1))} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <LogoMark size={34} />
          <Wordmark size={19} color="#FFFFFF" />
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(90).duration(550).easing(Easing.bezier(0.22, 1, 0.36, 1))} style={{ marginTop: space.xl }}>
          <Text style={{ fontFamily: FONT['800'], fontSize: 30, lineHeight: 36, color: '#FFFFFF', letterSpacing: -0.8 }}>
            Flip any file{'\n'}
            <Text style={{ color: '#F97316' }}>into what you need</Text>
          </Text>
          <Text style={{ marginTop: 8, fontFamily: FONT['500'], fontSize: 14, color: 'rgba(255,255,255,0.65)' }}>
            {tools.length} tools for PDFs, documents, images and video
          </Text>
        </Animated.View>
        <Animated.View
          entering={FadeInDown.delay(180).duration(550).easing(Easing.bezier(0.22, 1, 0.36, 1))}
          style={{ marginTop: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.sm, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: radius.pill, borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', paddingHorizontal: space.lg }}
        >
          <Search color="rgba(255,255,255,0.7)" size={18} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={`Search ${tools.length} tools`}
            placeholderTextColor="rgba(255,255,255,0.5)"
            style={{ flex: 1, height: 48, color: '#FFFFFF', fontSize: 15, fontFamily: FONT['500'] }}
          />
          {query ? (
            <PressScale label="Clear search" onPress={() => setQuery('')}>
              <X color="rgba(255,255,255,0.7)" size={18} />
            </PressScale>
          ) : null}
        </Animated.View>
      </NightBackdrop>

      {/* Category chips (sticky) */}
      <View style={{ backgroundColor: c.background, paddingVertical: space.md }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.sm }}>
          <Chip label="All" on={filter === 'all'} onPress={() => setFilter('all')} />
          {CATEGORIES.map((cat) => (
            <Chip key={cat.id} label={CATEGORY_SHORT[cat.id] ?? cat.name} on={filter === cat.id} onPress={() => (tap(), setFilter(cat.id))} />
          ))}
        </ScrollView>
      </View>

      <View style={{ paddingHorizontal: gutter, gap: space.lg, width: '100%', maxWidth: content, alignSelf: 'center' }}>
        <LicenceBanner />
        {groups.map((cat) => {
          const list = cat ? shown.filter((t) => t.category === cat.id) : shown;
          if (list.length === 0) return null;
          return (
            <Animated.View key={cat?.id ?? 'results'} layout={LinearTransition.duration(260)} style={{ gap: space.md }}>
              {cat && (
                <View>
                  <T size={18} weight="800">{cat.name}</T>
                  <T size={13} muted>{cat.description}</T>
                </View>
              )}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
                {list.map((t, i) => (
                  <ToolCard key={t.id} tool={t} index={i} width={cardWidth} />
                ))}
              </View>
            </Animated.View>
          );
        })}
        {shown.length === 0 && <T muted center>No tool matches “{query}”.</T>}
        <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.md }}>
          <ShieldCheck color={c.success} size={16} />
          <T size={12.5} muted style={{ flexShrink: 1 }}>Your files are processed privately and never kept.</T>
        </View>
      </View>
    </ScrollView>
    </>
  );
}

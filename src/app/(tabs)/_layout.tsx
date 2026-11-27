import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Tabs } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { History, LayoutGrid, UserRound, type LucideIcon } from 'lucide-react-native';
import { Gradient, tap } from '@/ui';
import { cardShadow, FONT, radius, useColors } from '@/theme';

const TAB_ICONS: Record<string, LucideIcon> = { index: LayoutGrid, history: History, account: UserRound };
const TAB_LABELS: Record<string, string> = { index: 'Tools', history: 'History', account: 'Account' };

/** Floating tab bar; a brand-gradient pill slides to the active tab. */
function TabBar({ state, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const c = useColors();
  const [width, setWidth] = useState(0);
  const item = state.routes.length ? width / state.routes.length : 0;
  const x = useSharedValue(0);
  useEffect(() => {
    x.value = withSpring(state.index * item, { damping: 18, stiffness: 220 });
  }, [state.index, item, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View style={{ paddingHorizontal: 16, paddingBottom: Math.max(insets.bottom, 10), paddingTop: 6, backgroundColor: 'transparent', position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' }}>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width - 12)}
        style={[{ width: '100%', maxWidth: 520, flexDirection: 'row', backgroundColor: c.card, borderRadius: radius.pill, borderWidth: 1, borderColor: c.border, padding: 6 }, cardShadow(c), { shadowOpacity: 0.12, elevation: 8 }]}
      >
        {item > 0 && (
          <Animated.View style={[{ position: 'absolute', left: 6, top: 6, bottom: 6, width: item }, pill]}>
            <Gradient style={{ flex: 1 }} />
          </Animated.View>
        )}
        {state.routes.map((route, index) => {
          const focused = index === state.index;
          const Icon = TAB_ICONS[route.name] ?? LayoutGrid;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={TAB_LABELS[route.name]}
              onPress={() => {
                tap();
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigateToTab(route.key);
              }}
              style={{ flex: 1, height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            >
              <Icon size={19} color={focused ? '#FFFFFF' : c.textMuted} strokeWidth={2.2} />
              <Text style={{ fontFamily: FONT[focused ? '700' : '600'], fontSize: 13, color: focused ? '#FFFFFF' : c.textMuted }}>{TAB_LABELS[route.name]}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const c = useColors();
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        headerStyle: { backgroundColor: c.background },
        headerTintColor: c.text,
        headerTitleStyle: { fontFamily: FONT['800'], fontSize: 20 },
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: c.background },
      }}
    >
      <Tabs.Screen name="index" options={{ headerShown: false, title: 'Tools' }} />
      <Tabs.Screen name="history" options={{ title: 'History' }} />
      <Tabs.Screen name="account" options={{ title: 'Account' }} />
    </Tabs>
  );
}

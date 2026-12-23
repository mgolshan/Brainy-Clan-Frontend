import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router/js-tabs';
import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import type { ColorValue } from 'react-native';

import { useMe } from '@/features/auth/hooks';
import { useChatBadge } from '@/features/chat/hooks';
import { badgeLabel } from '@/features/chat/messages';
import { chatTabVisible } from '@/features/chat/modes';
import { UpgradeWatcher } from '@/features/onboarding/components/UpgradeWatcher';
import { WorldUnlockWatcher } from '@/features/worlds/WorldUnlockSheet';
import { useTheme } from '@/ui';
import { classCopy } from '@/lib/classroomCopy';

type IconName = ComponentProps<typeof Ionicons>['name'];

function tabIcon(active: IconName, inactive: IconName) {
  function TabIcon({
    color,
    size,
    focused,
  }: {
    color: ColorValue;
    size: number;
    focused: boolean;
  }) {
    // Tabs always pass the resolved tint colour string (the theme colours are strings).
    return <Ionicons name={focused ? active : inactive} color={color as string} size={size} />;
  }
  return TabIcon;
}

export default function TabsLayout() {
  const { t } = useTranslation();
  const theme = useTheme();
  const c = theme.colors;
  const tall = theme.touchTarget >= 56;
  // Family chat: unread badge (polled every 60 s) + sending queued messages while signed in.
  const chatUnread = useChatBadge();
  // Chat mode `off` (Classroom): the Chat tab is not listed.
  const showChat = chatTabVisible(useMe().data);
  const copyTier = useMe().data?.family?.tier;

  return (
    <>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: c.primary,
          tabBarInactiveTintColor: c.textSubtle,
          tabBarStyle: {
            backgroundColor: c.tabBar,
            borderTopColor: theme.key === 'classic' ? c.borderStrong : c.border,
            borderTopWidth: theme.vibe === 'kid' ? 2 : theme.borderWidth,
            minHeight: tall ? 68 : undefined,
          },
          tabBarLabelStyle: {
            fontFamily: theme.fonts.bodyBold,
            fontSize: Math.round(theme.type.caption.size * (theme.key === 'classic' ? 0.95 : 0.85)),
          },
          tabBarIconStyle: tall ? { marginTop: 4 } : undefined,
          sceneStyle: { backgroundColor: c.background },
          animation: theme.reducedMotion ? 'none' : 'shift',
        }}>
        <Tabs.Screen
          name="index"
          options={{ title: t('tabs.home'), tabBarIcon: tabIcon('home', 'home-outline') }}
        />
        <Tabs.Screen
          name="play"
          options={{
            // "Learn" (games and videos); the route stays `play` so links and pushes keep working.
            title: t('tabs.learn'),
            tabBarIcon: tabIcon('school', 'school-outline'),
          }}
        />
        <Tabs.Screen
          name="chat"
          options={{
            href: showChat ? undefined : null,
            title: t('tabs.chat'),
            tabBarIcon: tabIcon('chatbubbles', 'chatbubbles-outline'),
            tabBarBadge: badgeLabel(chatUnread),
            tabBarBadgeStyle: {
              backgroundColor: c.danger,
              color: c.onDanger,
              fontFamily: theme.fonts.bodyBold,
            },
          }}
        />
        <Tabs.Screen
          name="family"
          options={{
            title: t(classCopy('tabs.family', copyTier)),
            tabBarIcon: tabIcon('people', 'people-outline'),
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: t('tabs.profile'),
            tabBarIcon: tabIcon('person-circle', 'person-circle-outline'),
          }}
        />
      </Tabs>
      {/* "New world unlocked!" once per world, only while the tabs are on screen. */}
      <WorldUnlockWatcher />
      {/* FTUE: "what's new for you" once after a plan upgrade (admins). */}
      <UpgradeWatcher />
    </>
  );
}

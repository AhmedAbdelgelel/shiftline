import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { duration } from '../../../shared/client';
import { ActionButton } from './UiParts';
import type { Translations } from '../i18n';
import { BellIcon, CheckIcon, CloseIcon } from '../icons';
import type { AppNotification } from '../notifications';
import { styles } from '../styles';
import type { Palette } from '../theme';

export function ClockOutConfirmModal({
  visible,
  worked,
  warn,
  busy,
  palette,
  t,
  rowDir,
  alignSide,
  onConfirm,
  onClose,
}: {
  visible: boolean;
  worked: number;
  warn: boolean;
  busy: boolean;
  palette: Palette;
  t: Translations;
  rowDir: 'row' | 'row-reverse';
  alignSide: 'left' | 'right';
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: palette.overlay }]}>
        <View style={[styles.card, styles.modalCard, { backgroundColor: palette.card, borderColor: palette.line }]}>
          <Text style={[styles.modalTitle, { color: palette.ink, textAlign: alignSide }]}>
            {t.clock.confirmTitle}
          </Text>

          <View
            style={[
              styles.between,
              styles.modalStatBox,
              { flexDirection: rowDir, backgroundColor: palette.cardSubtle, borderColor: palette.line },
            ]}
          >
            <Text style={[styles.body, { color: palette.muted }]}>{t.clock.netWork}</Text>
            <Text style={[styles.entryNet, { color: palette.ink }]}>{duration(worked, true)}</Text>
          </View>

          {warn && (
            <View
              style={[
                styles.banner,
                { backgroundColor: palette.amberBg, borderColor: palette.amber },
              ]}
            >
              <Text style={[styles.bannerText, { color: palette.amber, textAlign: alignSide }]}>
                {t.clock.confirmBreakNote}
              </Text>
            </View>
          )}

          <View style={styles.stackTight}>
            <ActionButton
              id="clock-confirm"
              label={t.clock.confirmBtn}
              palette={palette}
              primary
              disabled={busy}
              icon={<CheckIcon color={palette.primaryText} size={17} />}
              action={onConfirm}
            />
            <ActionButton label={t.clock.keepWorking} palette={palette} action={onClose} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function NotificationsModal({
  visible,
  notifications,
  palette,
  t,
  rowDir,
  alignSide,
  onTriggerTest,
  onClose,
}: {
  visible: boolean;
  notifications: AppNotification[];
  palette: Palette;
  t: Translations;
  rowDir: 'row' | 'row-reverse';
  alignSide: 'left' | 'right';
  onTriggerTest: () => void;
  onClose: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.overlay, { backgroundColor: palette.overlay }]}>
        <View
          style={[
            styles.card,
            styles.modalCard,
            styles.notifModal,
            { backgroundColor: palette.card, borderColor: palette.line },
          ]}
        >
          <View style={[styles.between, { flexDirection: rowDir }]}>
            <Text style={[styles.modalTitle, { color: palette.ink }]}>{t.notifications.title}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t.close}
              onPress={onClose}
              style={[
                styles.iconPill,
                { backgroundColor: palette.cardSubtle, borderColor: palette.line },
              ]}
            >
              <CloseIcon color={palette.ink} size={16} />
            </Pressable>
          </View>

          <ScrollView style={styles.notifList} contentContainerStyle={styles.stackTight}>
            {notifications.length > 0 ? (
              notifications.map((item) => {
                const kindMeta =
                  item.kind === 'break'
                    ? { label: t.notifications.badgeLive, bg: palette.amberBg, fg: palette.amber }
                    : item.kind === 'shift'
                      ? { label: t.notifications.badgeSchedule, bg: palette.pale, fg: palette.primary }
                      : item.kind === 'test'
                        ? { label: t.notifications.badgeNotice, bg: palette.greenBg, fg: palette.green }
                        : { label: t.notifications.badgeEntry, bg: palette.cardSubtle, fg: palette.muted };

                return (
                  <View
                    key={item.id}
                    style={[
                      styles.notifItem,
                      { backgroundColor: palette.cardSubtle, borderColor: palette.line },
                    ]}
                  >
                    <View style={[styles.between, { flexDirection: rowDir }]}>
                      <View style={[styles.statusPill, { backgroundColor: kindMeta.bg }]}>
                        <Text style={[styles.statusText, { color: kindMeta.fg }]}>
                          {kindMeta.label}
                        </Text>
                      </View>
                      <Text style={[styles.small, { color: palette.muted }]}>{item.timeLabel}</Text>
                    </View>
                    <Text style={[styles.cardTitle, { color: palette.ink, textAlign: alignSide }]}>
                      {item.title}
                    </Text>
                    <Text style={[styles.small, { color: palette.muted, textAlign: alignSide }]}>
                      {item.body}
                    </Text>
                  </View>
                );
              })
            ) : (
              <Text style={[styles.body, styles.emptyCentered, { color: palette.muted }]}>
                {t.notifications.empty}
              </Text>
            )}
          </ScrollView>

          <ActionButton
            primary
            palette={palette}
            label={t.notifications.sendTest}
            icon={<BellIcon color={palette.primaryText} size={17} />}
            action={onTriggerTest}
          />
        </View>
      </View>
    </Modal>
  );
}

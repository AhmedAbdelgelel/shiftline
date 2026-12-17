import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { duration, move, shortTime, type Entry } from '../../../shared/client';
import { ActionButton, LoadingSkeleton } from '../components/UiParts';
import type { Translations } from '../i18n';
import { HistoryIcon } from '../icons';
import { styles } from '../styles';
import type { Palette } from '../theme';

type HistoryTabProps = {
  day: string;
  date: string;
  from: string;
  to: string;
  weekly: boolean;
  historyPage: number;
  total: number;
  historyTotalSeconds: number;
  items: Entry[];
  loading: boolean;
  palette: Palette;
  t: Translations;
  isRTL: boolean;
  rowDir: 'row' | 'row-reverse';
  alignSide: 'left' | 'right';
  PrevChevron: React.ComponentType<{ color?: string; size?: number }>;
  NextChevron: React.ComponentType<{ color?: string; size?: number }>;
  getStatusStyle: (entry: Entry) => { label: string; bg: string; fg: string };
  onSetWeekly: (weekly: boolean) => void;
  onSelectHistoryDate: (date: string) => void;
  onSetPage: (updater: (page: number) => number) => void;
};

export function HistoryTab({
  day,
  date,
  from,
  to,
  weekly,
  historyPage,
  total,
  historyTotalSeconds,
  items,
  loading,
  palette,
  t,
  isRTL,
  rowDir,
  alignSide,
  PrevChevron,
  NextChevron,
  getStatusStyle,
  onSetWeekly,
  onSelectHistoryDate,
  onSetPage,
}: HistoryTabProps) {
  return (
    <>
      <Text style={[styles.title, { color: palette.ink, textAlign: alignSide }]}>
        {t.history.title}
      </Text>

      <View style={[styles.segmented, { flexDirection: rowDir, backgroundColor: palette.segBg }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{selected:!weekly}}
          onPress={() => onSetWeekly(false)}
          style={[
            styles.segmentBtn,
            !weekly && [styles.segmentActive, { backgroundColor: palette.card }],
          ]}
        >
          <Text style={[styles.segmentText, { color: !weekly ? palette.ink : palette.muted }]}>
            {t.history.day}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityState={{selected:weekly}}
          onPress={() => onSetWeekly(true)}
          style={[
            styles.segmentBtn,
            weekly && [styles.segmentActive, { backgroundColor: palette.card }],
          ]}
        >
          <Text style={[styles.segmentText, { color: weekly ? palette.ink : palette.muted }]}>
            {t.history.week}
          </Text>
        </Pressable>
      </View>

      <View style={[styles.between, { flexDirection: rowDir }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.previous}
          onPress={() => onSelectHistoryDate(move(date, weekly ? -7 : -1))}
          style={[styles.iconPill, { backgroundColor: palette.card, borderColor: palette.line }]}
        >
          <PrevChevron color={palette.ink} size={17} />
        </Pressable>

        <Text style={[styles.periodTitle, { color: palette.ink }]}>
          {weekly ? t.history.rangeTo(t.formatDay(from), t.formatDay(to)) : t.formatDay(from)}
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.next}
          disabled={(weekly ? to : date) >= day}
          onPress={() => onSelectHistoryDate(move(date, weekly ? 7 : 1) > day ? day : move(date, weekly ? 7 : 1))}
          style={[
            styles.iconPill,
            { backgroundColor: palette.card, borderColor: palette.line },
            (weekly ? to : date) >= day && styles.dimmed,
          ]}
        >
          <NextChevron color={palette.ink} size={17} />
        </Pressable>
      </View>

      <View
        style={[
          styles.summaryCard,
          {
            flexDirection: rowDir,
            backgroundColor: palette.heroBg,
            borderColor: palette.line,
          },
        ]}
      >
        <Text style={[styles.summaryLabel, { color: palette.heroMuted }]}>{t.history.totalWork}</Text>
        <Text style={[styles.summaryValue, { color: palette.heroAccent }]}>
          {duration(historyTotalSeconds, true)}
        </Text>
      </View>

      {loading ? (
        <LoadingSkeleton palette={palette} label={t.loading} variant="history" />
      ) : items.length > 0 ? (
        items.map((entry) => {
          const badge = getStatusStyle(entry);
          return (
            <View
              key={entry.id}
              style={[styles.card, { backgroundColor: palette.card, borderColor: palette.line }]}
            >
              <View style={[styles.between, { flexDirection: rowDir }]}>
                <Text style={[styles.cardTitle, { color: palette.ink }]}>
                  {t.formatDay(entry.clock_in)}
                </Text>
                <View style={[styles.statusPill, { backgroundColor: badge.bg }]}>
                  <View style={[styles.statusDot, { backgroundColor: badge.fg }]} />
                  <Text style={[styles.statusText, { color: badge.fg }]}>{badge.label}</Text>
                </View>
              </View>

              <View style={[styles.between, { flexDirection: rowDir }]}>
                <Text style={[styles.ltrTabular, { color: palette.ink }]}>
                  {`${shortTime(entry.clock_in)} – ${entry.clock_out ? shortTime(entry.clock_out) : t.history.now}`}
                </Text>
                <Text style={[styles.entryNet, { color: palette.accentInk }]}>
                  {duration(entry.netSeconds, true)}
                </Text>
              </View>

              <Text style={[styles.small, { color: palette.muted, textAlign: alignSide }]}>
                {`${t.history.overtime} ${duration(entry.overtimeSeconds)} · ${t.history.breakLabel} ${duration(entry.breakSeconds)}`}
              </Text>

              {!!entry.correction_note && (
                <View
                  style={[
                    styles.noteBox,
                    {
                      backgroundColor: palette.correctedBg,
                      borderLeftColor: isRTL ? 'transparent' : palette.correctedFg,
                      borderRightColor: isRTL ? palette.correctedFg : 'transparent',
                      borderLeftWidth: isRTL ? 0 : 2.5,
                      borderRightWidth: isRTL ? 2.5 : 0,
                    },
                  ]}
                >
                  <Text style={[styles.noteBoxText, { color: palette.correctedFg, textAlign: alignSide }]}>
                    {entry.correction_note}
                  </Text>
                </View>
              )}
            </View>
          );
        })
      ) : (
        <View
          style={[
            styles.card,
            styles.emptyStateCard,
            { backgroundColor: palette.card, borderColor: palette.line },
          ]}
        >
          <View
            style={[
              styles.emptyIconBadge,
              { backgroundColor: palette.cardSubtle, borderColor: palette.line },
            ]}
          >
            <HistoryIcon color={palette.muted} size={22} />
          </View>
          <Text style={[styles.cardTitle, { color: palette.ink }]}>{t.history.emptyTitle}</Text>
          <Text style={[styles.small, styles.emptyCentered, { color: palette.muted }]}>
            {t.history.empty}
          </Text>
        </View>
      )}

      {total > 20 && (
        <View style={[styles.splitRow, { flexDirection: rowDir }]}>
          <View style={styles.flex}>
            <ActionButton
              palette={palette}
              label={t.previousPage}
              disabled={historyPage === 1}
              action={() => onSetPage((page) => Math.max(1, page - 1))}
            />
          </View>
          <View style={styles.flex}>
            <ActionButton
              palette={palette}
              label={t.nextPage}
              disabled={historyPage * 20 >= total}
              action={() => onSetPage((page) => page + 1)}
            />
          </View>
        </View>
      )}
    </>
  );
}

import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { cairoDate, move, shortTime, type Lang, type Shift } from '../../../shared/client';
import { ActionButton, LoadingSkeleton } from '../components/UiParts';
import { dayNumber, shortWeekday, type Translations } from '../i18n';
import { ClockIcon, PinIcon, ShiftsIcon } from '../icons';
import { styles } from '../styles';
import type { Palette } from '../theme';

type ShiftsTabProps = {
  day: string;
  selectedShiftDate: string;
  shiftWeekDays: string[];
  shifts: Shift[];
  selectedDayShift: Shift | undefined;
  upcomingShifts: Shift[];
  loading: boolean;
  lang: Lang;
  palette: Palette;
  t: Translations;
  rowDir: 'row' | 'row-reverse';
  alignSide: 'left' | 'right';
  PrevChevron: React.ComponentType<{ color?: string; size?: number }>;
  NextChevron: React.ComponentType<{ color?: string; size?: number }>;
  onSelectDate: (date: string) => void;
  onGoToClock: () => void;
};

export function ShiftsTab({
  day,
  selectedShiftDate,
  shiftWeekDays,
  shifts,
  selectedDayShift,
  upcomingShifts,
  loading,
  lang,
  palette,
  t,
  rowDir,
  alignSide,
  PrevChevron,
  NextChevron,
  onSelectDate,
  onGoToClock,
}: ShiftsTabProps) {
  return (
    <>
      <View style={[styles.between, { flexDirection: rowDir }]}>
        <View style={styles.flex}>
          <Text style={[styles.title, { color: palette.ink, textAlign: alignSide }]}>
            {t.shifts.title}
          </Text>
          <Text style={[styles.small, { color: palette.muted, textAlign: alignSide }]}>
            {t.shifts.subtitle}
          </Text>
        </View>
        {selectedShiftDate !== day && (
          <Pressable
            accessibilityRole="button"
            onPress={() => onSelectDate(day)}
            style={[styles.chipBtn, { backgroundColor: palette.pale, borderColor: palette.line }]}
          >
            <Text style={[styles.chipBtnText, { color: palette.accentInk }]}>{t.today}</Text>
          </Pressable>
        )}
      </View>

      <View style={[styles.between, { flexDirection: rowDir }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.previousWeek}
          onPress={() => onSelectDate(move(selectedShiftDate, -7))}
          style={[styles.iconPill, { backgroundColor: palette.card, borderColor: palette.line }]}
        >
          <PrevChevron color={palette.ink} size={17} />
        </Pressable>

        <Text style={[styles.periodTitle, { color: palette.ink }]}>
          {t.shifts.weekRange(t.formatDay(shiftWeekDays[0]), t.formatDay(shiftWeekDays[6]))}
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.nextWeek}
          onPress={() => onSelectDate(move(selectedShiftDate, 7))}
          style={[styles.iconPill, { backgroundColor: palette.card, borderColor: palette.line }]}
        >
          <NextChevron color={palette.ink} size={17} />
        </Pressable>
      </View>

      <View style={[styles.strip, { flexDirection: rowDir }]}>
        {shiftWeekDays.map((dayOption) => {
          const hasShift = shifts.some(
            (shift) => !shift.cancelled && cairoDate(new Date(shift.planned_start)) === dayOption,
          );
          const chosen = dayOption === selectedShiftDate;
          const isTodayCell = dayOption === day;
          return (
            <Pressable
              key={dayOption}
              accessibilityRole="button"
              accessibilityLabel={t.formatDay(dayOption)}
              accessibilityState={{selected:chosen}}
              onPress={() => onSelectDate(dayOption)}
              style={[
                styles.stripDay,
                {
                  backgroundColor: chosen ? palette.primary : palette.card,
                  borderColor: chosen
                    ? palette.primary
                    : isTodayCell
                      ? palette.accentInk
                      : palette.line,
                },
              ]}
            >
              <Text
                style={[styles.stripWeekday, { color: chosen ? palette.primaryText : palette.muted }]}
              >
                {shortWeekday(dayOption, lang)}
              </Text>
              <Text
                style={[styles.stripDateNum, { color: chosen ? palette.primaryText : palette.ink }]}
              >
                {dayNumber(dayOption)}
              </Text>
              <View
                style={[
                  styles.shiftDot,
                  {
                    backgroundColor: hasShift
                      ? chosen
                        ? palette.primaryText
                        : palette.accentInk
                      : 'transparent',
                  },
                ]}
              />
            </Pressable>
          );
        })}
      </View>

      <View
        style={[
          styles.shiftFocusCard,
          { backgroundColor: palette.heroBg, borderColor: palette.line },
        ]}
      >
        <View style={[styles.shiftFocusAccent, { backgroundColor: palette.heroAccent,alignSelf:lang==="ar"?"flex-end":"flex-start" }]} />
        <Text style={[styles.shiftFocusDate, { color: palette.heroMuted, textAlign: alignSide }]}>
          {t.formatDay(selectedShiftDate)}
        </Text>

        {selectedDayShift ? (
          <>
            <Text style={[styles.shiftFocusTime, { color: palette.heroInk, textAlign: alignSide }]}>
              {`${shortTime(selectedDayShift.planned_start)} – ${shortTime(selectedDayShift.planned_end)}`}
            </Text>
            <View style={[styles.inlineRow, { flexDirection: rowDir }]}>
              <PinIcon color={palette.heroAccent} size={15} />
              <Text style={[styles.shiftFocusLoc, { color: palette.heroMuted }]}>
                {selectedDayShift.location}
              </Text>
            </View>
          </>
        ) : (
          <Text style={[styles.shiftFocusEmpty, { color: palette.heroInk, textAlign: alignSide }]}>
            {t.shifts.noShiftOnDay}
          </Text>
        )}
      </View>

      {selectedShiftDate === day && selectedDayShift && (
        <ActionButton
          label={t.shifts.goToClock}
          palette={palette}
          primary
          icon={<ClockIcon color={palette.primaryText} size={17} />}
          action={onGoToClock}
        />
      )}

      <Text style={[styles.sectionHeading, { color: palette.ink, textAlign: alignSide }]}>
        {t.shifts.upcomingTitle}
      </Text>

      {loading ? (
        <LoadingSkeleton palette={palette} label={t.loading} variant="shifts" />
      ) : upcomingShifts.length > 0 ? (
        <View style={[styles.groupedCard, { backgroundColor: palette.card, borderColor: palette.line }]}>
          {upcomingShifts.map((shift, index) => {
            const shiftDay = cairoDate(new Date(shift.planned_start));
            return (
              <Pressable
                key={shift.id}
                accessibilityRole="button"
                onPress={() => onSelectDate(shiftDay)}
                style={({ pressed }) => [
                  styles.upcomingRow,
                  {
                    flexDirection: rowDir,
                    borderTopColor: palette.line,
                    borderTopWidth: index > 0 ? 1 : 0,
                  },
                  pressed && { backgroundColor: palette.cardSubtle },
                ]}
              >
                <View style={styles.flex}>
                  <Text style={[styles.cardTitle, { color: palette.ink, textAlign: alignSide }]}>
                    {t.formatDay(shift.planned_start)}
                  </Text>
                  <View style={[styles.inlineRow, { flexDirection: rowDir }]}>
                    <PinIcon color={palette.muted} size={13} />
                    <Text style={[styles.small, { color: palette.muted, flexShrink:1 }]}>{shift.location}</Text>
                  </View>
                </View>

                <View style={[styles.inlineRow, { flexDirection: rowDir }]}>
                  <Text style={[styles.ltrTabular, { color: palette.ink }]}>
                    {`${shortTime(shift.planned_start)} – ${shortTime(shift.planned_end)}`}
                  </Text>
                  <NextChevron color={palette.muted} size={16} />
                </View>
              </Pressable>
            );
          })}
        </View>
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
            <ShiftsIcon color={palette.muted} size={22} />
          </View>
          <Text style={[styles.cardTitle, { color: palette.ink }]}>{t.shifts.emptyTitle}</Text>
          <Text style={[styles.small, styles.emptyCentered, { color: palette.muted }]}>
            {t.shifts.noUpcoming}
          </Text>
        </View>
      )}
    </>
  );
}

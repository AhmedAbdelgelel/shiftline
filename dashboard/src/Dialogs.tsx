import {useEffect,useState,type FormEvent,type RefObject} from 'react';
import {
  cairoInputValue,
  cairoInstant,
  duration,
  humanDay,
  shortTime,
  type Entry,
  type Lang,
  type Member,
  type Shift,
} from '../../shared/client';
import {Button,PersonCell,StatusBadge} from './components';
import {dict} from './i18n';
import {Icon,type IconName} from './icons';

export type ShiftDialogState = {date: string; employee: string; shift?: Shift};
export type ShiftInfoState = {shift: Shift; employee: Member; delayed: boolean};

export function DashboardDialog({
  dialogRef,
  lang,
  detail,
  shiftInfo,
  shiftDialog,
  edit,
  cancelShift,
  busy,
  error,
  employees,
  shifts,
  today,
  serverTime,
  onClose,
  onStartEdit,
  onBackFromEdit,
  onApprove,
  onForceClose,
  onSaveCorrection,
  onSaveShift,
  onCancelShiftStep,
  onValidationError,
  onOpenEmployeeRecords,
  onEditShiftFromInfo,
}: {
  dialogRef: RefObject<HTMLDialogElement | null>;
  lang: Lang;
  detail: Entry | null;
  shiftInfo: ShiftInfoState | null;
  shiftDialog: ShiftDialogState | null;
  edit: boolean;
  cancelShift: boolean;
  busy: boolean;
  error: string;
  employees: Member[];
  shifts: Shift[];
  today: string;
  serverTime?: string;
  onClose: () => void;
  onStartEdit: () => void;
  onBackFromEdit: () => void;
  onApprove: (id: string) => void;
  onForceClose?: (id: string, body: {clock_out: string; correction_note: string}) => void;
  onSaveCorrection: (id: string, body: {clock_in: string; clock_out: string; correction_note: string}) => void;
  onSaveShift: (body: {user_id?: string; location: string; planned_start: string; planned_end: string}, shiftId?: string) => void;
  onCancelShiftStep: () => void;
  onValidationError: (message: string) => void;
  onOpenEmployeeRecords: (userId: string) => void;
  onEditShiftFromInfo: (info: ShiftInfoState) => void;
}) {
  const t = dict[lang];
  const [clockInInput, setClockInInput] = useState('');
  const [clockOutInput, setClockOutInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [forceCloseOpen, setForceCloseOpen] = useState(false);

  useEffect(() => {
    if (detail && edit) {
      setClockInInput(cairoInputValue(detail.clock_in));
      setClockOutInput(detail.clock_out ? cairoInputValue(detail.clock_out) : '');
      setNoteInput(detail.correction_note ?? '');
    }
    if (!detail || detail.clock_out) {
      setForceCloseOpen(false);
    }
  }, [detail, edit]);

  function handleForceCloseSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail || !onForceClose) return;
    const note = noteInput.trim();
    if (!note) {
      onValidationError(t.dialogs.missingReason);
      return;
    }
    const [d2, t2] = clockOutInput.split('T');
    if (!d2 || !t2) {
      onValidationError(t.dialogs.invalidClockRange);
      return;
    }
    try {
      const endIso = cairoInstant(d2, t2, lang);
      if (Date.parse(endIso) <= Date.parse(detail.clock_in)) {
        onValidationError(t.dialogs.invalidClockRange);
        return;
      }
      onForceClose(detail.id, {clock_out: endIso, correction_note: note});
    } catch {
      onValidationError(t.dialogs.invalidClockRange);
    }
  }

  const isDrawer = !!detail || !!shiftInfo;
  const employeeName = (id: string) => employees.find(u => u.id === id)?.name ?? t.common.employeeFallback;
  const shiftForDetail = detail?.shift_id ? shifts.find(s => s.id === detail.shift_id) : undefined;

  const title = detail
    ? edit
      ? t.dialogs.correctTimes
      : t.dialogs.entryDetails
    : shiftInfo
      ? t.dialogs.shiftDetails
      : shiftDialog?.shift
        ? t.dialogs.editShift
        : t.dialogs.newShift;

  const previewNet = (() => {
    if (!detail || !edit || !clockInInput || !clockOutInput) return null;
    try {
      const [d1, t1] = clockInInput.split('T');
      const [d2, t2] = clockOutInput.split('T');
      if (!d1 || !t1 || !d2 || !t2) return null;
      const startMs = Date.parse(cairoInstant(d1, t1, lang));
      const endMs = Date.parse(cairoInstant(d2, t2, lang));
      const sec = Math.floor((endMs - startMs) / 1000) - detail.breakSeconds;
      return sec >= 0 ? duration(sec) : '—';
    } catch {
      return '—';
    }
  })();

  const timelineEvents: {label: string; iso: string; icon: IconName; tone: 'green' | 'amber' | 'neutral'}[] = detail
    ? [
        {label: t.dialogs.events.clockIn, iso: detail.clock_in, icon: 'LogIn', tone: 'green'},
        ...detail.breaks.flatMap(b => [
          {label: t.dialogs.events.breakStart, iso: b.start_at, icon: 'Coffee' as const, tone: 'amber' as const},
          ...(b.end_at
            ? [{label: t.dialogs.events.breakEnd, iso: b.end_at, icon: 'Play' as const, tone: 'green' as const}]
            : []),
        ]),
        ...(detail.clock_out
          ? [{label: t.dialogs.events.clockOut, iso: detail.clock_out, icon: 'LogOut' as const, tone: 'neutral' as const}]
          : []),
      ]
    : [];

  function handleCorrectionSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detail) return;
    try {
      const parse = (val: string) => {
        const [date, time] = val.split('T');
        if (!date || !time) throw new Error(t.dialogs.invalidClockRange);
        return cairoInstant(date, time, lang);
      };
      const clockInIso = parse(clockInInput);
      const clockOutIso = parse(clockOutInput);
      const inMs = Date.parse(clockInIso);
      const outMs = Date.parse(clockOutIso);
      if (outMs <= inMs) {
        onValidationError(t.dialogs.invalidClockRange);
        return;
      }
      const parsedServer = serverTime ? Date.parse(serverTime) : Number.NaN;
      const referenceMs = Number.isFinite(parsedServer) ? Math.max(Date.now(), parsedServer) : Date.now();
      if (outMs > referenceMs + 60_000) {
        onValidationError(t.dialogs.futureClockOut);
        return;
      }
      if (detail.breaks.some(b => Date.parse(b.start_at) < inMs || !b.end_at || Date.parse(b.end_at) > outMs)) {
        onValidationError(t.dialogs.breaksOutsideWindow);
        return;
      }
      const trimmedNote = noteInput.trim();
      if (!trimmedNote) {
        onValidationError(t.dialogs.missingReason);
        return;
      }
      onSaveCorrection(detail.id, {
        clock_in: clockInIso,
        clock_out: clockOutIso,
        correction_note: trimmedNote,
      });
    } catch (err) {
      onValidationError(err instanceof Error ? err.message : t.dialogs.invalidClockRange);
    }
  }

  function handleShiftSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!shiftDialog) return;
    try {
      const f = new FormData(event.currentTarget);
      const shiftDate = String(f.get('date') ?? '').trim();
      const location = String(f.get('location') ?? '').trim();
      if (!location) {
        onValidationError(t.dialogs.missingLocation);
        return;
      }
      const plannedStart = cairoInstant(shiftDate, String(f.get('start') ?? ''), lang);
      const plannedEnd = cairoInstant(shiftDate, String(f.get('end') ?? ''), lang);
      if (Date.parse(plannedEnd) <= Date.parse(plannedStart)) {
        onValidationError(t.dialogs.invalidShiftRange);
        return;
      }
      const body = {
        location,
        planned_start: plannedStart,
        planned_end: plannedEnd,
      };
      onSaveShift(
        shiftDialog.shift ? body : {...body, user_id: String(f.get('employee'))},
        shiftDialog.shift?.id
      );
    } catch (err) {
      onValidationError(err instanceof Error ? err.message : t.dialogs.invalidShiftRange);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="dialogTitle"
      className={isDrawer ? 'drawer' : 'modal-box'}
    >
      <div className="mb-4 flex items-center justify-between gap-2 border-b border-line pb-3.5">
        <h2 id="dialogTitle" className="text-lg font-bold tracking-tight text-ink">
          {title}
        </h2>
        <button
          type="button"
          aria-label={t.common.close}
          title={t.common.close}
          onClick={onClose}
          className="grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-hover hover:text-ink"
        >
          <Icon name="X" className="h-[18px] w-[18px]" />
        </button>
      </div>

      {error && (isDrawer || !!shiftDialog) && (
        <p
          role="alert"
          className="mb-3 rounded-[11px] px-3.5 py-2.5 text-sm"
          style={{backgroundColor: 'var(--sl-alert-bg)', color: 'var(--sl-alert-text)'}}
        >
          {error}
        </p>
      )}

      {detail && !edit && (
        <div className="grid gap-4">
          <div className="flex items-center justify-between gap-3">
            <PersonCell name={employeeName(detail.user_id)} id={detail.user_id} size="lg" />
            <StatusBadge entry={detail} lang={lang} />
          </div>

          <p className="text-sm text-muted">
            {humanDay(detail.clock_in, lang)} · {shiftForDetail?.location ?? t.common.noShift}
          </p>

          <div
            className={`grid rounded-[13px] border border-line bg-subtle px-2 py-4 text-center ${
              detail.overtimeSeconds > 0 ? 'grid-cols-3' : 'grid-cols-2'
            }`}
          >
            <div>
              <small className="text-xs text-muted">{t.dialogs.netWork}</small>
              <bdi className="mt-1 block text-[20px] font-semibold text-ink tabular-nums sm:text-[22px]">
                {duration(detail.netSeconds, true)}
              </bdi>
            </div>
            <div className="border-s border-line">
              <small className="text-xs text-muted">{t.dialogs.breakLabel}</small>
              <bdi className="mt-1 block text-[20px] font-semibold text-ink tabular-nums sm:text-[22px]">
                {duration(detail.breakSeconds, true)}
              </bdi>
            </div>
            {detail.overtimeSeconds > 0 && (
              <div className="border-s border-line">
                <small className="text-xs text-muted">{t.dialogs.overtime}</small>
                <bdi className="mt-1 block text-[20px] font-semibold text-accent-ink tabular-nums sm:text-[22px]">
                  +{duration(detail.overtimeSeconds, true)}
                </bdi>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between text-sm">
            <small className="text-muted">{t.dialogs.plannedSchedule}</small>
            <bdi className="font-semibold text-ink">
              {shiftForDetail ? `${shortTime(shiftForDetail.planned_start)} – ${shortTime(shiftForDetail.planned_end)}` : '—'}
            </bdi>
          </div>

          {detail.late && (
            <div className="flex items-center justify-between text-sm text-[#c2541c] dark:text-[#fb923c]">
              <span>{t.dialogs.lateArrival}</span>
              <span className="font-semibold">{t.dialogs.lateForStart}</span>
            </div>
          )}

          <div className="border-y border-line py-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-muted">
              {t.dialogs.activityLog}
            </p>
            <div className="relative grid gap-2.5">
              {timelineEvents.length > 1 && (
                <i
                  aria-hidden="true"
                  className="pointer-events-none absolute start-4 top-4 bottom-4 w-px bg-line"
                />
              )}
              {timelineEvents.map((ev, idx) => {
                const badgeCls =
                  ev.tone === 'green'
                    ? 'border-accent/25 bg-pale text-accent-ink'
                    : ev.tone === 'amber'
                      ? 'border-[#d97706]/30 bg-[#fef4e4] text-[#a85609] dark:bg-[#2b1d0a] dark:text-[#f5b841]'
                      : 'border-line bg-subtle text-ink';
                return (
                  <div key={idx} className="relative z-10 flex items-center gap-3 text-sm text-ink">
                    <i className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border not-italic ${badgeCls}`}>
                      <Icon name={ev.icon} className="h-4 w-4" />
                    </i>
                    <span className="font-medium">{ev.label}</span>
                    <bdi className="ms-auto rounded-md border border-line bg-subtle px-2 py-0.5 text-xs font-semibold text-ink tabular-nums">
                      {shortTime(ev.iso)}
                    </bdi>
                  </div>
                );
              })}
            </div>
          </div>

          {detail.breakWarning && (
            <p
              className="flex items-start gap-2 rounded-[11px] px-3.5 py-2.5 text-sm font-semibold"
              style={{backgroundColor: 'var(--sl-warn-bg)', color: 'var(--sl-warn-text)'}}
            >
              <Icon name="AlertTriangle" className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{t.dialogs.breakWarning}</span>
            </p>
          )}

          {detail.correction_note && (
            <div className="flex items-start gap-2.5 rounded-[11px] bg-pale px-3.5 py-2.5 text-sm text-pale-ink">
              <Icon name="PencilLine" className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <b className="block">{t.dialogs.correctionReasonLabel}</b>
                <span>{detail.correction_note}</span>
              </div>
            </div>
          )}

          {!detail.clock_out && onForceClose && (
            forceCloseOpen ? (
              <form onSubmit={handleForceCloseSubmit} className="grid gap-3 rounded-[12px] border border-line bg-subtle p-3.5">
                <label>
                  {t.dialogs.clockOutCairo}
                  <input
                    type="datetime-local"
                    step="1"
                    value={clockOutInput}
                    onChange={e => setClockOutInput(e.target.value)}
                    required
                  />
                </label>
                <label>
                  {t.dialogs.correctionReasonLabel}
                  <textarea
                    rows={2}
                    required
                    maxLength={500}
                    placeholder={t.dialogs.correctionPlaceholder}
                    value={noteInput}
                    onChange={e => setNoteInput(e.target.value)}
                  />
                </label>
                <div className="flex gap-2">
                  <Button type="submit" variant="primary" disabled={busy} className="flex-1">
                    {t.dialogs.forceCloseSubmit}
                  </Button>
                  <Button onclick={() => setForceCloseOpen(false)}>
                    {t.common.close}
                  </Button>
                </div>
              </form>
            ) : (
              <Button
                onclick={() => {
                  setClockOutInput(cairoInputValue(serverTime ?? new Date().toISOString()));
                  setNoteInput('');
                  setForceCloseOpen(true);
                }}
                className="w-full"
              >
                <Icon name="Square" className="h-4 w-4" />
                {t.dialogs.forceCloseEntry}
              </Button>
            )
          )}

          {detail.clock_out && detail.status !== 'approved' && (
            <div className="grid gap-2.5">
              <Button variant="primary" disabled={busy} onclick={() => onApprove(detail.id)} className="min-h-12 w-full">
                <Icon name="Check" className="h-4 w-4" />
                {t.dialogs.approveEntry}
              </Button>
              <Button onclick={onStartEdit} className="w-full">
                <Icon name="PencilLine" className="h-4 w-4" />
                {t.dialogs.correctTimes}
              </Button>
            </div>
          )}

          <Button variant="link" onclick={() => onOpenEmployeeRecords(detail.user_id)} className="justify-start">
            <Icon name="History" className="h-4 w-4" />
            {t.dialogs.allEmployeeRecords}
          </Button>
        </div>
      )}

      {detail && edit && (
        <form onSubmit={handleCorrectionSubmit} className="grid gap-3.5">
          <PersonCell
            name={employeeName(detail.user_id)}
            id={detail.user_id}
            sub={humanDay(detail.clock_in, lang)}
            size="sm"
          />

          <label>
            {t.dialogs.clockInCairo}
            <input
              name="a"
              type="datetime-local"
              step="1"
              value={clockInInput}
              onChange={e => setClockInInput(e.target.value)}
              required
            />
          </label>

          <label>
            {t.dialogs.clockOutCairo}
            <input
              name="b"
              type="datetime-local"
              step="1"
              value={clockOutInput}
              onChange={e => setClockOutInput(e.target.value)}
              required
            />
          </label>

          {previewNet !== null && (
            <div className="flex items-center justify-between rounded-[11px] bg-pale px-3.5 py-2.5 text-sm text-pale-ink">
              <span>{t.dialogs.netAfterCorrection}</span>
              <bdi className="font-semibold">{previewNet}</bdi>
            </div>
          )}

          <label>
            {t.dialogs.correctionReasonLabel}
            <textarea
              name="note"
              rows={3}
              required
              maxLength={500}
              placeholder={t.dialogs.correctionPlaceholder}
              value={noteInput}
              onChange={e => setNoteInput(e.target.value)}
            />
            <small className="text-xs font-normal text-muted">{t.dialogs.correctionHint}</small>
          </label>

          <Button type="submit" variant="primary" disabled={busy} className="min-h-12 w-full">
            {t.dialogs.saveCorrection}
          </Button>
          <Button variant="link" onclick={onBackFromEdit}>
            {t.dialogs.backToDetails}
          </Button>
        </form>
      )}

      {shiftInfo && !detail && (
        <div className="grid gap-4">
          <PersonCell name={shiftInfo.employee.name} id={shiftInfo.employee.id} size="lg" />
          <p className="text-sm text-muted">
            {humanDay(shiftInfo.shift.planned_start, lang)} · {shiftInfo.shift.location}
          </p>
          <div className="flex items-center justify-between rounded-[13px] border border-line bg-subtle px-4 py-3 text-sm">
            <span className="text-muted">{t.dialogs.plannedTime}</span>
            <bdi className="font-semibold text-ink">
              {shortTime(shiftInfo.shift.planned_start)} – {shortTime(shiftInfo.shift.planned_end)}
            </bdi>
          </div>
          <p className="rounded-[11px] bg-pale px-3.5 py-2.5 text-sm text-pale-ink">
            {shiftInfo.delayed ? t.dialogs.notClockedInYet : t.dialogs.shiftNotStarted}
          </p>
          {shiftInfo.shift.planned_start.slice(0, 10) >= today && (
            <Button onclick={() => onEditShiftFromInfo(shiftInfo)} className="w-full">
              <Icon name="PencilLine" className="h-4 w-4" />
              {t.dialogs.editShift}
            </Button>
          )}
          <Button variant="link" onclick={() => onOpenEmployeeRecords(shiftInfo.employee.id)} className="justify-start">
            <Icon name="History" className="h-4 w-4" />
            {t.dialogs.allEmployeeRecords}
          </Button>
        </div>
      )}

      {shiftDialog && (
        <form className="grid gap-3.5" onSubmit={handleShiftSubmit}>
          <label>
            {t.dialogs.employee}
            <select name="employee" defaultValue={shiftDialog.employee} disabled={!!shiftDialog.shift} required>
              {employees.map(u => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>

          <label>
            {t.dialogs.date}
            <input name="date" type="date" defaultValue={shiftDialog.date} required />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label>
              {t.dialogs.start}
              <input
                name="start"
                type="time"
                defaultValue={shiftDialog.shift ? shortTime(shiftDialog.shift.planned_start) : '09:00'}
                required
              />
            </label>
            <label>
              {t.dialogs.end}
              <input
                name="end"
                type="time"
                defaultValue={shiftDialog.shift ? shortTime(shiftDialog.shift.planned_end) : '17:00'}
                required
              />
            </label>
          </div>

          <label>
            {t.dialogs.location}
            <input
              name="location"
              defaultValue={shiftDialog.shift?.location}
              required
              maxLength={120}
              placeholder={t.dialogs.locationPlaceholder}
            />
            <small className="text-xs font-normal text-muted">{t.dialogs.locationHint}</small>
          </label>

          <Button variant="primary" type="submit" disabled={busy} className="min-h-12 w-full">
            {t.dialogs.saveShift}
          </Button>

          {shiftDialog.shift && (
            <Button variant="danger" disabled={busy} onclick={onCancelShiftStep} className="w-full">
              <Icon name="Trash2" className="h-4 w-4" />
              {cancelShift ? t.dialogs.confirmCancel : t.dialogs.cancelShift}
            </Button>
          )}
        </form>
      )}
    </dialog>
  );
}

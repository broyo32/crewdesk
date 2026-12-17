// CrewDesk Cloud Functions: push notifications.
//  - Immediate: a new event, "Voy a comprar", join requests, being accepted.
//  - Scheduled (every 5 minutes): event reminders and medication doses.
//  - Scheduled (09:00 Madrid): summary of the day's events, on days with any.
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp, type DocumentReference } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { onDocumentCreated, onDocumentUpdated, onDocumentWritten } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger, setGlobalOptions } from 'firebase-functions/v2';
import { nextReminder, occurrencesBetween, type Recurrence } from '../../src/lib/recurrence';
import { today } from '../../src/lib/time';
import { dateToWall, relativeDayText, timeOf } from './text';

initializeApp();
setGlobalOptions({ region: 'europe-west1', maxInstances: 2 });
const db = getFirestore();

interface Push {
  title: string;
  body: string;
  link: string;
  tag?: string;
}

interface GroupDoc {
  name: string;
  emoji?: string;
  memberIds: string[];
  adminIds: string[];
  memberNames?: Record<string, string>;
}

const INVALID = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument']);

async function sendTo(uids: string[], msg: Push): Promise<void> {
  const unique = [...new Set(uids)];
  if (!unique.length) return;
  const snaps = await Promise.all(unique.map((u) => db.collection('users').doc(u).collection('tokens').get()));
  const refs: DocumentReference[] = [];
  const tokens: string[] = [];
  snaps.forEach((s) => s.docs.forEach((d) => {
    refs.push(d.ref);
    tokens.push(d.get('token'));
  }));
  if (!tokens.length) return;
  const res = await getMessaging().sendEachForMulticast({
    tokens,
    data: { title: msg.title, body: msg.body, link: msg.link, tag: msg.tag ?? '' },
    webpush: { headers: { Urgency: 'high', TTL: '86400' } },
  });
  await Promise.all(
    res.responses.map((r, i) => (!r.success && r.error && INVALID.has(r.error.code) ? refs[i].delete() : null)),
  );
  logger.info('push', { title: msg.title, sent: res.successCount, failed: res.failureCount });
}

async function getGroup(gid: string): Promise<GroupDoc | null> {
  const snap = await db.collection('groups').doc(gid).get();
  return snap.exists ? (snap.data() as GroupDoc) : null;
}

const nameOf = (g: GroupDoc, uid: string) => g.memberNames?.[uid] ?? 'Alguien';

// ---------- Events ----------

interface EventDoc {
  title: string;
  emoji?: string;
  allDay: boolean;
  start: string;
  recurrence: Recurrence | null;
  exdates?: string[];
  remindMinutes: number | null;
  forUids?: string[];
  createdBy: string;
  nextReminderAt?: Timestamp | null;
  nextOccurrence?: string | null;
}

const SCHEDULE_FIELDS: (keyof EventDoc)[] = ['start', 'allDay', 'recurrence', 'exdates', 'remindMinutes'];

function computeNext(ev: EventDoc, after: Date) {
  if (ev.remindMinutes === null || ev.remindMinutes === undefined) return { nextReminderAt: null, nextOccurrence: null };
  const next = nextReminder(ev.start, ev.recurrence, ev.exdates ?? [], ev.allDay, ev.remindMinutes, after);
  return next ? { nextReminderAt: Timestamp.fromDate(next.at), nextOccurrence: next.occurrence } : { nextReminderAt: null, nextOccurrence: null };
}

export const onEventWritten = onDocumentWritten('groups/{gid}/events/{eid}', async (event) => {
  const before = event.data?.before.data() as EventDoc | undefined;
  const after = event.data?.after.data() as EventDoc | undefined;
  if (!after) return;

  const changed = !before || SCHEDULE_FIELDS.some((k) => JSON.stringify(before[k] ?? null) !== JSON.stringify(after[k] ?? null));
  if (changed) {
    const next = computeNext(after, new Date());
    if (after.nextReminderAt?.toMillis() !== next.nextReminderAt?.toMillis() || after.nextOccurrence !== next.nextOccurrence) {
      await event.data!.after.ref.update(next);
    }
  }

  if (!before) {
    const g = await getGroup(event.params.gid);
    if (!g) return;
    const others = (after.forUids?.length ? after.forUids : g.memberIds).filter((u) => u !== after.createdBy);
    const day = relativeDayText(after.start.slice(0, 10));
    await sendTo(others, {
      title: `${nameOf(g, after.createdBy)} ha añadido un evento`,
      body: `${after.emoji ? after.emoji + ' ' : ''}${after.title} · ${day}${after.allDay ? '' : ` a las ${timeOf(after.start)}`}`,
      link: `/g/${event.params.gid}/calendario?dia=${after.start.slice(0, 10)}`,
    });
  }
});

// ---------- Shopping ping ----------

export const onPing = onDocumentCreated('groups/{gid}/pings/{pid}', async (event) => {
  const ping = event.data?.data();
  if (!ping) return;
  const g = await getGroup(event.params.gid);
  if (g && ping.type === 'shopping') {
    await sendTo(g.memberIds.filter((u) => u !== ping.by), {
      title: `🛒 ${nameOf(g, ping.by)} va a comprar`,
      body: `Lista «${ping.listName}». Si falta algo, añádelo ahora.`,
      link: `/g/${event.params.gid}/compra`,
      tag: `shopping-${event.params.gid}`,
    });
  }
  await event.data!.ref.delete();
});

// ---------- Membership ----------

export const onJoinRequest = onDocumentCreated('groups/{gid}/joinRequests/{uid}', async (event) => {
  const g = await getGroup(event.params.gid);
  if (!g) return;
  await sendTo(g.adminIds, {
    title: `${event.data?.get('name') ?? 'Alguien'} quiere unirse`,
    body: `${g.emoji ?? ''} ${g.name}: toca para aceptar`.trim(),
    link: `/g/${event.params.gid}/ajustes`,
  });
});

export const onGroupUpdated = onDocumentUpdated('groups/{gid}', async (event) => {
  const before = event.data?.before.data() as GroupDoc | undefined;
  const after = event.data?.after.data() as GroupDoc | undefined;
  if (!before || !after) return;
  const added = after.memberIds.filter((u) => !before.memberIds.includes(u));
  if (added.length) {
    await sendTo(added, { title: '¡Ya estás dentro!', body: `Te han aceptado en ${after.emoji ?? ''} ${after.name}`, link: `/g/${event.params.gid}` });
  }
});

// ---------- Daily summary (09:00) ----------

interface DayItem {
  start: string;
  allDay: boolean;
  text: string;
}

/** Builds "Todo el día · 🎂 Cumple de Ana" / "10:00 🦷 Dentista" lines for each member with events today. */
function dailyLines(items: DayItem[]): string[] {
  return [...items]
    .sort((a, b) => (a.allDay !== b.allDay ? (a.allDay ? -1 : 1) : a.start.localeCompare(b.start)))
    .map((i) => `${i.allDay ? 'Todo el día' : timeOf(i.start)} · ${i.text}`);
}

export const dailySummary = onSchedule({ schedule: '0 9 * * *', timeZone: 'Europe/Madrid', retryCount: 0 }, async () => {
  const day = today();
  const perUser = new Map<string, DayItem[]>();
  const groups = await db.collection('groups').get();
  for (const g of groups.docs) {
    const group = g.data() as GroupDoc;
    const events = await g.ref.collection('events').get();
    for (const e of events.docs) {
      const ev = e.data() as EventDoc;
      const targets = ev.forUids?.length ? ev.forUids.filter((u) => group.memberIds.includes(u)) : group.memberIds;
      for (const occ of occurrencesBetween(ev.start, ev.recurrence, ev.exdates ?? [], day, day)) {
        const item = { start: occ, allDay: ev.allDay, text: `${ev.emoji ? ev.emoji + ' ' : ''}${ev.title}` };
        for (const uid of targets) perUser.set(uid, [...(perUser.get(uid) ?? []), item]);
      }
    }
  }
  await Promise.all(
    [...perUser].map(([uid, items]) =>
      sendTo([uid], {
        title: `📅 Hoy tienes ${items.length === 1 ? '1 evento' : `${items.length} eventos`}`,
        body: dailyLines(items).join('\n'),
        link: `/calendario?dia=${day}`,
        tag: `daily-${day}`,
      }),
    ),
  );
});

// ---------- Scheduled reminders ----------

export const tick = onSchedule({ schedule: 'every 5 minutes', timeZone: 'Europe/Madrid', retryCount: 0 }, async () => {
  const now = Timestamp.now();
  await Promise.all([eventReminders(now), medReminders(now)]);
});

async function eventReminders(now: Timestamp) {
  const due = await db.collectionGroup('events').where('nextReminderAt', '<=', now).limit(200).get();
  for (const d of due.docs) {
    const ev = d.data() as EventDoc;
    const gid = d.ref.parent.parent!.id;
    const g = await getGroup(gid);
    const occ = ev.nextOccurrence ?? ev.start;
    // Skip reminders that are more than 6 hours late (e.g. after an outage).
    const late = now.toMillis() - (ev.nextReminderAt?.toMillis() ?? 0) > 6 * 3600000;
    if (g && !late) {
      const day = occ.slice(0, 10);
      const when = ev.allDay ? relativeDayText(day) : ev.remindMinutes === 0 ? 'Ahora' : `${relativeDayText(day)} a las ${timeOf(occ)}`;
      await sendTo(ev.forUids?.length ? ev.forUids : g.memberIds, {
        title: `${ev.emoji ? ev.emoji + ' ' : ''}${ev.title}`,
        body: when,
        link: `/g/${gid}/calendario?dia=${day}`,
        tag: `${d.id}-${occ}`,
      });
    }
    await d.ref.update(computeNext(ev, now.toDate()));
  }
}

interface MedDoc {
  name: string;
  dose?: string;
  everyHours: number;
  until?: string | null;
  nextDoseAt: Timestamp;
}

async function medReminders(now: Timestamp) {
  const due = await db.collectionGroup('meds').where('nextDoseAt', '<=', now).limit(200).get();
  for (const d of due.docs) {
    const med = d.data() as MedDoc;
    const childRef = d.ref.parent.parent!;
    const gid = childRef.parent.parent!.id;
    const [g, child] = await Promise.all([getGroup(gid), childRef.get()]);
    const late = now.toMillis() - med.nextDoseAt.toMillis() > 3 * 3600000;
    if (g && child.exists && !late) {
      await sendTo(g.memberIds, {
        title: `💊 Toca ${med.name}`,
        body: `${child.get('name')}${med.dose ? ` · ${med.dose}` : ''}. Pulsa «Dada» en la app al dársela.`,
        link: `/g/${gid}/hijos/${childRef.id}`,
        tag: `med-${d.id}`,
      });
    }
    // Move to the next slot in the future.
    const step = Math.max(1, med.everyHours) * 3600000;
    let next = med.nextDoseAt.toMillis();
    while (next <= now.toMillis()) next += step;
    const ended = med.until && dateToWall(new Date(next)).slice(0, 10) > med.until;
    await d.ref.update(ended ? { nextDoseAt: null, active: false } : { nextDoseAt: Timestamp.fromMillis(next) });
  }
}


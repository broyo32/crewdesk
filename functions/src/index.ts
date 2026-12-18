// CrewDesk Cloud Functions: push notifications.
//  - Immediate: a new event, "Voy a comprar", join requests, being accepted.
//  - Scheduled (every 5 minutes): event reminders, medication doses (kids and
//    pets) and reminders with a time.
//  - Scheduled (09:00 Madrid): summary of the day's events and pet care tasks,
//    including care that became overdue (notified once), on days with any.
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp, type DocumentReference } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { onDocumentCreated, onDocumentDeleted, onDocumentUpdated, onDocumentWritten } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { logger, setGlobalOptions } from 'firebase-functions/v2';
import { nextReminder, occurrencesBetween, type Recurrence } from '../../src/lib/recurrence';
import { today } from '../../src/lib/time';
import { careStatus, daysLate, dueDay, type CareSchedule } from '../../src/lib/cares';
import { computeAccess, type ProfileKind, type Shares } from '../../src/lib/sharing';
import { birthdayOn, birthdayTitle, monthDayIn } from '../../src/lib/birthdays';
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
  memberBirthdays?: Record<string, string>;
  modules?: string[];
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
  /** Created by accepting a plan proposal: the plan's own notice is sent instead. */
  fromPlan?: boolean;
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

  if (!before && !after.fromPlan) {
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
  // Plans: a proposal ("¿Vamos el sábado?") and its answer.
  if (g && ping.type === 'plan') {
    await sendTo(g.memberIds.filter((u) => u !== ping.by), {
      title: `💞 ${nameOf(g, ping.by)} te propone un plan`,
      body: `${ping.title} · ¿Vamos ${ping.when}?`,
      link: `/g/${event.params.gid}/planes`,
    });
  }
  if (g && ping.type === 'plan_answer' && typeof ping.to === 'string' && g.memberIds.includes(ping.to)) {
    await sendTo([ping.to], ping.accepted
      ? { title: `🎉 ¡${nameOf(g, ping.by)} se apunta!`, body: `${ping.title} · ${ping.when}. Ya está en el calendario.`, link: `/g/${event.params.gid}/calendario?dia=${ping.day}` }
      : { title: `${nameOf(g, ping.by)} prefiere otro día`, body: `${ping.title} · ${ping.when}. Proponed otra fecha.`, link: `/g/${event.params.gid}/planes` });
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
  const changed = added.length > 0 || before.memberIds.some((u) => !after.memberIds.includes(u));
  if (changed) await resyncShares(event.params.gid, after.memberIds);
});

// When a CrewDesk is deleted, what was shared with it stops being shared.
export const onGroupDeleted = onDocumentDeleted('groups/{gid}', async (event) => {
  await resyncShares(event.params.gid, null);
});

// ---------- Children and pets shared between CrewDesks (see src/lib/sharing.ts) ----------

/**
 * A CrewDesk's members changed (or it was deleted: members = null): update the
 * permission lists of every child/pet shared with it.
 */
async function resyncShares(gid: string, members: string[] | null) {
  const pointers = await db.collection('groups').doc(gid).collection('shared').get();
  for (const ptr of pointers.docs) {
    const { kind, homeGid, profileId } = ptr.data() as { kind: ProfileKind; homeGid: string; profileId: string };
    const ref = db.collection('groups').doc(homeGid).collection(kind).doc(profileId);
    const snap = await ref.get();
    if (!snap.exists) {
      await ptr.ref.delete();
      continue;
    }
    const shares: Shares = { ...((snap.get('shares') as Shares | undefined) ?? {}) };
    if (!shares[gid]) {
      await ptr.ref.delete();
      continue;
    }
    if (members) shares[gid] = { ...shares[gid], uids: members };
    else delete shares[gid];
    const { access, viewerIds } = computeAccess(kind, shares);
    await ref.update({ shares, access, viewerIds });
    if (kind === 'pets') {
      const cares = await db.collection('groups').doc(homeGid).collection('cares').where('petId', '==', profileId).get();
      await Promise.all(cares.docs.map((c) => c.ref.update({ viewerIds: access.cares?.read ?? [], editorIds: access.cares?.write ?? [] })));
    }
    if (!members) await ptr.ref.delete();
  }
}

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

interface CareDoc {
  title: string;
  emoji?: string;
  petId: string | null;
  schedule: CareSchedule;
  startDay: string;
  lastDoneDay?: string | null;
  lateNotifiedFor?: string | null;
  viewerIds?: string[];
}

interface Summary {
  events: DayItem[];
  cares: string[];
  late: string[];
  link?: string;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const dailySummary = onSchedule({ schedule: '0 9 * * *', timeZone: 'Europe/Madrid', retryCount: 0 }, async () => {
  const day = today();
  const perUser = new Map<string, Summary>();
  const summaryOf = (uid: string) => {
    if (!perUser.has(uid)) perUser.set(uid, { events: [], cares: [], late: [] });
    return perUser.get(uid)!;
  };
  const users = new Set<string>();
  const groups = await db.collection('groups').get();
  for (const g of groups.docs) {
    const group = g.data() as GroupDoc;
    group.memberIds.forEach((u) => users.add(u));

    const events = await g.ref.collection('events').get();
    for (const e of events.docs) {
      const ev = e.data() as EventDoc;
      const targets = ev.forUids?.length ? ev.forUids.filter((u) => group.memberIds.includes(u)) : group.memberIds;
      for (const occ of occurrencesBetween(ev.start, ev.recurrence, ev.exdates ?? [], day, day)) {
        const item = { start: occ, allDay: ev.allDay, text: `${ev.emoji ? ev.emoji + ' ' : ''}${ev.title}` };
        for (const uid of targets) summaryOf(uid).events.push(item);
      }
    }

    // Members' birthdays (from their profile), for the other members. Someone
    // in several CrewDesks is announced once.
    for (const [u, md] of Object.entries(group.memberBirthdays ?? {})) {
      if (!group.memberIds.includes(u) || monthDayIn(md, Number(day.slice(0, 4))) !== day) continue;
      const text = `🎂 Hoy es el cumpleaños de ${nameOf(group, u)}`;
      for (const uid of group.memberIds.filter((x) => x !== u)) {
        const s = summaryOf(uid);
        if (!s.events.some((e) => e.text === text)) s.events.push({ start: `${day}T00:00`, allDay: true, text });
      }
    }

    // Birthdays of children and pets (from their birth date), for members and
    // people the profile is shared with.
    for (const kind of ['children', 'pets'] as const) {
      if (!group.modules?.includes(kind === 'children' ? 'kids' : 'pets')) continue;
      const profiles = await g.ref.collection(kind).get();
      for (const p of profiles.docs) {
        const age = p.get('status') === 'pregnancy' ? null : birthdayOn(p.get('birthDate'), day);
        if (age === null) continue;
        const item = { start: `${day}T00:00`, allDay: true, text: `🎂 ${birthdayTitle(p.get('name'), age)}` };
        const targets = [...new Set([...group.memberIds, ...((p.get('viewerIds') as string[] | undefined) ?? [])])];
        for (const uid of targets) summaryOf(uid).events.push(item);
      }
    }

    if (group.modules?.includes('pets')) {
      const [cares, pets] = await Promise.all([g.ref.collection('cares').get(), g.ref.collection('pets').get()]);
      const petName = new Map(pets.docs.map((p) => [p.id, `${p.get('emoji') ?? ''} ${p.get('name')}`.trim()]));
      for (const c of cares.docs) {
        const care = c.data() as CareDoc;
        const status = careStatus(care, day);
        const label = `${care.emoji ? care.emoji + ' ' : ''}${care.title}${care.petId && petName.has(care.petId) ? ` (${petName.get(care.petId)})` : ''}`;
        // Members, plus people from CrewDesks the pet is shared with.
        const targets = [...new Set([...group.memberIds, ...(care.viewerIds ?? [])])];
        if (status === 'today') {
          for (const uid of targets) Object.assign(summaryOf(uid), { link: summaryOf(uid).link ?? `/g/${g.id}/mascotas` }).cares.push(label);
        } else if (status === 'late' && care.lateNotifiedFor !== dueDay(care)) {
          // Overdue care is notified once, then only shown on the home screen.
          const n = daysLate(care, day);
          for (const uid of targets) Object.assign(summaryOf(uid), { link: summaryOf(uid).link ?? `/g/${g.id}/mascotas` }).late.push(`⚠️ ${label}: ${n === 1 ? 'tocaba ayer' : `tocaba hace ${n} días`}`);
          await c.ref.update({ lateNotifiedFor: dueDay(care) });
        }
      }
    }

    // Tidy up shared reminders done more than 2 days ago.
    await cleanReminders(g.ref.collection('reminders'));
  }
  await Promise.all([...users].map((u) => cleanReminders(db.collection('users').doc(u).collection('reminders'))));

  await Promise.all(
    [...perUser].map(([uid, s]) => {
      const parts = [
        s.events.length ? plural(s.events.length, 'evento', 'eventos') : '',
        s.cares.length ? plural(s.cares.length, 'cuidado', 'cuidados') : '',
        s.late.length ? plural(s.late.length, 'atrasado', 'atrasados') : '',
      ].filter(Boolean);
      if (!parts.length) return null;
      return sendTo([uid], {
        title: `📅 Hoy: ${parts.join(' · ')}`,
        body: [...dailyLines(s.events), ...s.late, ...s.cares.map((c) => `🐾 ${c}`)].join('\n'),
        link: s.events.length ? `/calendario?dia=${day}` : s.link ?? '/',
        tag: `daily-${day}`,
      });
    }),
  );
});

async function cleanReminders(col: FirebaseFirestore.CollectionReference) {
  const done = await col.where('done', '==', true).get();
  const cutoff = Date.now() - 2 * 86400000;
  await Promise.all(done.docs.filter((d) => (d.get('doneAt')?.toMillis() ?? 0) < cutoff).map((d) => d.ref.delete()));
}

// ---------- Scheduled reminders ----------

export const tick = onSchedule({ schedule: 'every 5 minutes', timeZone: 'Europe/Madrid', retryCount: 0 }, async () => {
  const now = Timestamp.now();
  await Promise.all([eventReminders(now), medReminders(now), timedReminders(now)]);
});

/** Reminders with a time: users/{uid}/reminders (personal) or groups/{gid}/reminders (everyone). */
async function timedReminders(now: Timestamp) {
  const due = await db.collectionGroup('reminders').where('pushAt', '<=', now).limit(200).get();
  for (const d of due.docs) {
    const r = d.data() as { text: string; done?: boolean; pushAt: Timestamp };
    const owner = d.ref.parent.parent!;
    const late = now.toMillis() - r.pushAt.toMillis() > 6 * 3600000;
    if (!r.done && !late) {
      if (owner.parent.id === 'users') {
        await sendTo([owner.id], { title: `🔔 ${r.text}`, body: 'Recordatorio', link: '/', tag: `rem-${d.id}` });
      } else {
        const g = await getGroup(owner.id);
        if (g) await sendTo(g.memberIds, { title: `🔔 ${r.text}`, body: `Recordatorio para todos en ${g.emoji ?? ''} ${g.name}`.replace('  ', ' '), link: '/', tag: `rem-${d.id}` });
      }
    }
    await d.ref.update({ pushAt: null });
  }
}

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
      // Also people from other CrewDesks it's shared with, if they can see its health.
      const sharedWith = (child.get('access')?.health?.read as string[] | undefined) ?? [];
      await sendTo([...g.memberIds, ...sharedWith], {
        title: `💊 Toca ${med.name}`,
        body: `${child.get('name')}${med.dose ? ` · ${med.dose}` : ''}. Pulsa «Dada» en la app al dársela.`,
        link: `/g/${gid}/${childRef.parent.id === 'pets' ? 'mascotas' : 'hijos'}/${childRef.id}`,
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


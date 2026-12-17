import { arrayRemove, arrayUnion, collection, deleteDoc, deleteField, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { modulesFor, type Group, type GroupType, type ModuleId } from './types';

export function newCode(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

export async function createGroup(opts: {
  uid: string;
  userName: string;
  name: string;
  emoji: string;
  description: string;
  type: GroupType;
  modules?: ModuleId[];
}): Promise<string> {
  const ref = doc(collection(db, 'groups'));
  const code = newCode();
  const batch = writeBatch(db);
  batch.set(ref, {
    name: opts.name.trim(),
    emoji: opts.emoji,
    description: opts.description.trim(),
    type: opts.type,
    modules: opts.modules ?? modulesFor(opts.type),
    memberIds: [opts.uid],
    adminIds: [opts.uid],
    memberNames: { [opts.uid]: opts.userName },
    inviteCode: code,
    createdBy: opts.uid,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'invites', code), { groupId: ref.id, groupName: opts.name.trim(), emoji: opts.emoji, createdBy: opts.uid });
  await batch.commit();
  return ref.id;
}

export function inviteLink(code: string): string {
  return `${window.location.origin}/unirse/${code}`;
}

export async function regenerateInvite(group: Group): Promise<void> {
  const code = newCode();
  const batch = writeBatch(db);
  batch.set(doc(db, 'invites', code), { groupId: group.id, groupName: group.name, emoji: group.emoji, createdBy: group.createdBy });
  batch.delete(doc(db, 'invites', group.inviteCode));
  batch.update(doc(db, 'groups', group.id), { inviteCode: code });
  await batch.commit();
}

/** Couples are both admins: neither should have to approve the other forever. */
export async function approve(group: Group, uid: string, name: string): Promise<void> {
  const coupleType = group.type === 'pareja' || group.type === 'pareja_casa';
  const batch = writeBatch(db);
  batch.update(doc(db, 'groups', group.id), {
    memberIds: arrayUnion(uid),
    ...(coupleType ? { adminIds: arrayUnion(uid) } : {}),
    [`memberNames.${uid}`]: name,
  });
  batch.delete(doc(db, 'groups', group.id, 'joinRequests', uid));
  await batch.commit();
}

export async function reject(groupId: string, uid: string): Promise<void> {
  await deleteDoc(doc(db, 'groups', groupId, 'joinRequests', uid));
}

export async function leave(group: Group, uid: string): Promise<void> {
  const batch = writeBatch(db);
  const remaining = group.memberIds.filter((m) => m !== uid);
  const admins = group.adminIds.filter((a) => a !== uid);
  const update: Record<string, unknown> = {
    memberIds: arrayRemove(uid),
    adminIds: arrayRemove(uid),
    [`memberNames.${uid}`]: deleteField(),
  };
  // If the last admin leaves, the oldest remaining member takes over.
  if (admins.length === 0 && remaining.length > 0) update.adminIds = [remaining[0]];
  batch.update(doc(db, 'groups', group.id), update);
  await batch.commit();
}

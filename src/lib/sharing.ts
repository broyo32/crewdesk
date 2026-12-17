// Sharing a child or a pet with other CrewDesks.
//
// A profile lives in one CrewDesk (its "home"); its members can do everything.
// It can be shared with other CrewDesks, each with a set of parts and
// view-only or edit. Firestore rules can't loop over groups, so the profile
// keeps flat lists of who may read/write each part (`access`) and who may see
// the profile at all (`viewerIds`). They are rebuilt here whenever the shares
// change, and by a Cloud Function when someone joins or leaves a CrewDesk.

export type ChildPart = 'daily' | 'health' | 'info';
export type PetPart = 'cares' | 'health' | 'info';
export type Part = ChildPart | PetPart;
export type ProfileKind = 'children' | 'pets';

export const PARTS: Record<ProfileKind, { part: Part; label: string }[]> = {
  children: [
    { part: 'daily', label: 'Día a día (tomas, pañales, sueño, embarazo)' },
    { part: 'health', label: 'Salud y medicación' },
    { part: 'info', label: 'Ficha (alergias, pediatra, tallas…)' },
  ],
  pets: [
    { part: 'cares', label: 'Cuidados' },
    { part: 'health', label: 'Salud y medicación' },
    { part: 'info', label: 'Ficha (chip, alergias, veterinario…)' },
  ],
};

export interface Share {
  parts: Part[];
  edit: boolean;
  /** Members of the shared CrewDesk when last synced. */
  uids: string[];
}

export type Shares = Record<string, Share>;
export type Access = Partial<Record<Part, { read: string[]; write: string[] }>>;

/** Subcollection of a profile → the part that protects it. */
export const SUB_PART: Record<string, Part> = { logs: 'daily', checklist: 'daily', meds: 'health', growth: 'health', details: 'info' };

/** Fields of the profile's "Ficha" that only the info part may see; they live in details/info. */
export const DETAIL_FIELDS: Record<ProfileKind, string[]> = {
  children: ['allergies', 'bloodType', 'pediatrician', 'school', 'clothesSize', 'shoeSize'],
  pets: ['species', 'breed', 'chip', 'allergies', 'vet'],
};

const uniq = (a: string[]) => [...new Set(a)].sort();

export function computeAccess(kind: ProfileKind, shares: Shares | undefined): { access: Access; viewerIds: string[] } {
  const access: Access = {};
  for (const { part } of PARTS[kind]) access[part] = { read: [], write: [] };
  const viewers: string[] = [];
  for (const share of Object.values(shares ?? {})) {
    viewers.push(...share.uids);
    for (const part of share.parts) {
      const a = access[part];
      if (!a) continue;
      a.read.push(...share.uids);
      if (share.edit) a.write.push(...share.uids);
    }
  }
  for (const a of Object.values(access)) {
    a.read = uniq(a.read);
    a.write = uniq(a.write);
  }
  return { access, viewerIds: uniq(viewers) };
}

/** Rights of one person on one part. Members of the home CrewDesk can do everything. */
export function rights(access: Access | undefined, part: Part, uid: string, isHomeMember: boolean): { read: boolean; write: boolean } {
  if (isHomeMember) return { read: true, write: true };
  const a = access?.[part];
  return { read: !!a?.read.includes(uid), write: !!a?.write.includes(uid) };
}

/** Pointer kept in the shared CrewDesk so it can list what is shared with it. */
export const pointerId = (kind: ProfileKind, homeGid: string, id: string) => `${kind}_${homeGid}_${id}`;

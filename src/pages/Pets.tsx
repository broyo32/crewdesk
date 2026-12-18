import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router-dom';
import { addDoc, collection, deleteDoc, doc, orderBy, query, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth, useGroups, useLive, useLiveDoc } from '../lib/hooks';
import { useCares, useSharedPetCares, PET_EMOJIS } from '../lib/pets';
import { age } from '../lib/kids';
import { careStatus } from '../lib/cares';
import { today } from '../lib/time';
import { rights, type PetPart } from '../lib/sharing';
import { saveDetails, setShare, useDetails, useProfiles } from '../lib/shared';
import { AddButton, DetailHeader, Icon, PageHeader, Sheet, useToast } from '../components/ui';
import { CareRow, CareSheet, sortCares } from '../components/Cares';
import { GrowthList, GrowthSheet, MedSheet, MedsDue, UpcomingFor } from '../components/Health';
import { ShareSection } from '../components/Share';
import type { Care, Group, Growth, InGroup, Pet } from '../lib/types';

/** A group whose id is another CrewDesk (for paths) but keeps names from both. */
function asHome(view: Group, home: string, groups: Group[]): Group {
  const h = groups.find((g) => g.id === home);
  return { ...view, id: home, memberNames: { ...(h?.memberNames ?? {}), ...view.memberNames } };
}

const petLink = (p: InGroup<Pet>, gid: string) => (p.home === gid ? p.id : `${p.id}?casa=${p.home}`);

// ---------- List: all care tasks + the animals ----------

export function Pets() {
  const group = useOutletContext<Group>();
  const { user } = useAuth();
  const { groups } = useGroups();
  const { data: pets, loading } = useProfiles<Pet>(group, 'pets');
  const own = pets.filter((p) => p.home === group.id);
  const sharedPets = pets.filter((p) => p.home !== group.id);
  const { data: ownCares } = useCares(group.id);
  const sharedCares = useSharedPetCares(user!.uid, sharedPets, groups.map((g) => g.id));
  const cares: (Care & { home: string })[] = [...ownCares.map((c) => ({ ...c, home: group.id })), ...sharedCares];
  const [adding, setAdding] = useState(false);
  const [careSheet, setCareSheet] = useState<{ care?: Care } | null>(null);
  const petOf = (c: Care & { home: string }) => pets.find((p) => p.id === c.petId && p.home === c.home);
  const day = today();
  const pending = cares.filter((c) => careStatus(c, day) !== 'ok').length;
  const memberOf = (gid: string) => groups.some((g) => g.id === gid);

  return (
    <main className="screen">
      <PageHeader
        title="Mascotas"
        sub={pending ? `${pending} ${pending === 1 ? 'cuidado pendiente' : 'cuidados pendientes'} hoy` : pets.length ? 'Todo al día' : 'Animales y sus cuidados'}
        back="/"
        backLabel={`${group.emoji} ${group.name}`}
        action={pets.length > 0 ? <AddButton label="Añadir animal" onClick={() => setAdding(true)} /> : undefined}
      />

      {!loading && pets.length === 0 && (
        <div className="hero" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 12 }}>
          <span style={{ fontSize: 36 }}>🐾</span>
          <span className="mid">Añade a vuestros animales</span>
          <p style={{ color: 'var(--on-navy-2)', fontSize: 14 }}>Una ficha por animal, o una por grupo (los peces del acuario, las tortugas…). Después, sus cuidados: quién los ha hecho y cuándo toca el siguiente.</p>
          <button type="button" className="btn" onClick={() => setAdding(true)}><Icon name="plus" /> Añadir animal</button>
        </div>
      )}

      {(pets.length > 0 || cares.length > 0) && (
        <section className="stack">
          <div className="row between">
            <h2>Cuidados</h2>
            <button type="button" className="btn small secondary" onClick={() => setCareSheet({})}>Añadir</button>
          </div>
          {cares.length === 0 ? (
            <p className="empty tile">Añade lo que hay que hacer y cada cuánto: limpiar areneros, rellenar el bebedero, cambiar el agua de las tortugas…</p>
          ) : (
            <div className="list">
              {sortCares(cares, day).map((c) => {
                const pet = petOf(c);
                const mine = c.home === group.id;
                const canMark = mine || memberOf(c.home) || !!pet?.access?.cares?.write.includes(user!.uid);
                return (
                  <CareRow key={c.home + c.id} group={mine ? group : asHome(group, c.home, groups)} care={c} pet={pet} readOnly={!canMark} onEdit={mine ? () => setCareSheet({ care: c }) : undefined} />
                );
              })}
            </div>
          )}
        </section>
      )}

      {pets.length > 0 && (
        <section className="stack">
          <h2>Animales</h2>
          <div className="list">
            {pets.map((p) => {
              const n = cares.filter((c) => c.petId === p.id && c.home === p.home && careStatus(c, day) !== 'ok').length;
              return (
                <Link key={p.home + p.id} to={petLink(p, group.id)} className="item" style={{ textDecoration: 'none' }}>
                  <span className="emoji-badge">{p.emoji}</span>
                  <span className="grow">
                    <b style={{ display: 'block' }}>{p.name}</b>
                    <span className="faint">{p.home !== group.id ? `Compartido desde ${p.homeLabel ?? 'otro CrewDesk'}` : [p.kind === 'group' ? 'Grupo' : p.species || p.breed, p.birthDate ? age(p.birthDate) : ''].filter(Boolean).join(' · ') || 'Ficha'}</span>
                  </span>
                  {n > 0 && <span className="pill amber">{n} pendiente{n > 1 ? 's' : ''}</span>}
                  <Icon name="chevron" size={18} />
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {adding && <AddPet group={group} onClose={() => setAdding(false)} />}
      {careSheet && <CareSheet group={group} pets={own} care={careSheet.care} onClose={() => setCareSheet(null)} />}
    </main>
  );
}

function AddPet({ group, onClose }: { group: Group; onClose: () => void }) {
  const nav = useNavigate();
  const [kind, setKind] = useState<Pet['kind']>('animal');
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('🐱');
  async function save() {
    if (!name.trim()) return;
    const ref = await addDoc(collection(db, 'groups', group.id, 'pets'), { name: name.trim(), emoji, kind, createdAt: serverTimestamp() });
    onClose();
    nav(ref.id);
  }
  return (
    <Sheet title="Nuevo animal" onClose={onClose}>
      <div className="seg">
        <button type="button" className={kind === 'animal' ? 'on' : ''} onClick={() => setKind('animal')}>Un animal</button>
        <button type="button" className={kind === 'group' ? 'on' : ''} onClick={() => setKind('group')}>Un grupo</button>
      </div>
      <div className="emoji-row" role="group" aria-label="Emoticono">
        {PET_EMOJIS.map((e) => (
          <button key={e} type="button" className={e === emoji ? 'on' : ''} aria-pressed={e === emoji} onClick={() => setEmoji(e)}>{e}</button>
        ))}
      </div>
      <label className="field">Nombre<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === 'group' ? 'Ej. Peces del acuario' : 'Ej. Misi'} autoFocus /></label>
      {kind === 'group' && <p className="faint">Para animales que se cuidan juntos y no necesitan ficha propia: peces, tortugas, un hormiguero…</p>}
      <button type="button" className="btn block" onClick={save} disabled={!name.trim()}>Guardar</button>
    </Sheet>
  );
}

// ---------- One pet ----------

interface PCtx {
  viewGid: string;
  visibleIn: string[];
  full: boolean;
  can: Record<PetPart, { read: boolean; write: boolean }>;
  homeGroup?: Group;
}

export function PetPage() {
  const viewGroup = useOutletContext<Group>();
  const { user } = useAuth();
  const { groups } = useGroups();
  const { pid } = useParams();
  const [params] = useSearchParams();
  const homeGid = params.get('casa') || viewGroup.id;
  const homeGroup = groups.find((g) => g.id === homeGid);
  const { data: pet, loading } = useLiveDoc<Pet>(`groups/${homeGid}/pets/${pid}`);
  const [tab, setTab] = useState<'cares' | 'health' | 'info' | null>(null);
  const back = `/g/${viewGroup.id}/mascotas`;
  if (loading) return null;
  if (!pet) return <Navigate to={back} replace />;
  const p = { ...pet, id: pid! };
  const full = !!homeGroup;
  const uid = user!.uid;
  const ctx: PCtx = {
    viewGid: viewGroup.id,
    visibleIn: [homeGid, ...Object.keys(p.shares ?? {})],
    full,
    homeGroup,
    can: { cares: rights(p.access, 'cares', uid, full), health: rights(p.access, 'health', uid, full), info: rights(p.access, 'info', uid, full) },
  };
  const group = asHome(viewGroup, homeGid, groups);
  const current = tab ?? (ctx.can.cares.read ? 'cares' : 'health');

  return (
    <main className="screen">
      <DetailHeader title={`${p.emoji} ${p.name}`} back={back} />
      {homeGid !== viewGroup.id && (
        <p className="faint" style={{ textAlign: 'center', marginTop: -8 }}>Compartido desde {homeGroup ? `${homeGroup.emoji} ${homeGroup.name}` : p.homeLabel ?? 'otro CrewDesk'}{!full && !Object.values(ctx.can).some((c) => c.write) ? ' · solo ver' : ''}</p>
      )}
      <div className="seg">
        {ctx.can.cares.read && <button type="button" className={current === 'cares' ? 'on' : ''} onClick={() => setTab('cares')}>Cuidados</button>}
        <button type="button" className={current === 'health' ? 'on' : ''} onClick={() => setTab('health')}>Salud</button>
        <button type="button" className={current === 'info' ? 'on' : ''} onClick={() => setTab('info')}>Ficha</button>
      </div>
      {current === 'cares' && ctx.can.cares.read && <PetCares group={group} pet={p} ctx={ctx} />}
      {current === 'health' && <PetHealth group={group} pet={p} ctx={ctx} />}
      {current === 'info' && <PetInfo group={group} pet={p} ctx={ctx} />}
    </main>
  );
}

function PetCares({ group, pet, ctx }: { group: Group; pet: Pet & { id: string }; ctx: PCtx }) {
  const { user } = useAuth();
  const { groups } = useGroups();
  const home = { ...pet, home: group.id } as InGroup<Pet>;
  // From home: all its cares; from elsewhere: only those that list me.
  const homeCares = useCares(ctx.full ? group.id : undefined).data;
  const shared = useSharedPetCares(user!.uid, ctx.full ? [] : [home], groups.map((g) => g.id));
  const all: Care[] = ctx.full ? homeCares : shared;
  const pets = useProfiles<Pet>(ctx.full ? ctx.homeGroup : undefined, 'pets').data.filter((p) => p.home === group.id);
  const [sheet, setSheet] = useState<{ care?: Care } | null>(null);
  const own = sortCares(all.filter((c) => c.petId === pet.id));
  return (
    <section className="stack">
      <div className="row between">
        <h2>Sus cuidados</h2>
        {ctx.full && <button type="button" className="btn small secondary" onClick={() => setSheet({})}>Añadir</button>}
      </div>
      {own.length === 0 ? (
        <p className="empty tile">{ctx.full ? 'Nada todavía. Los cuidados de toda la casa (como los areneros) están en la pantalla de Mascotas.' : 'No hay cuidados de este animal.'}</p>
      ) : (
        <div className="list">{own.map((c) => <CareRow key={c.id} group={group} care={c} pet={pet} showPet={false} readOnly={!ctx.can.cares.write} onEdit={ctx.full ? () => setSheet({ care: c }) : undefined} />)}</div>
      )}
      {sheet && ctx.homeGroup && <CareSheet group={ctx.homeGroup} pets={pets} care={sheet.care} petId={pet.id} onClose={() => setSheet(null)} />}
    </section>
  );
}

function PetHealth({ group, pet, ctx }: { group: Group; pet: Pet & { id: string }; ctx: PCtx }) {
  const base = `groups/${group.id}/pets/${pet.id}`;
  const h = ctx.can.health;
  const [addMed, setAddMed] = useState(false);
  const [addWeight, setAddWeight] = useState(false);
  const q = useMemo(() => (h.read ? query(collection(db, base, 'growth'), orderBy('date', 'desc')) : null), [base, h.read]);
  const { data: growth } = useLive<Growth>(q, [q]);
  return (
    <>
      <UpcomingFor visibleIn={ctx.visibleIn} defaultGid={ctx.viewGid} link={{ petId: pet.id }} emoji="💉" label="Veterinario, vacunas y desparasitación" empty="Nada programado. Añade la próxima vacuna o desparasitación y os llegará el aviso." />
      {h.read && (
        <>
          <MedsDue group={group} base={base} readOnly={!h.write} />
          {h.write && <button type="button" className="btn secondary" onClick={() => setAddMed(true)}><Icon name="plus" size={18} /> Añadir medicación</button>}
          <section className="stack">
            <div className="row between">
              <h2>Peso</h2>
              {h.write && <button type="button" className="btn small secondary" onClick={() => setAddWeight(true)}>Añadir</button>}
            </div>
            {growth.length === 0 ? <p className="empty tile">Sin pesos todavía</p> : <GrowthList list={growth} base={base} readOnly={!h.write} />}
          </section>
        </>
      )}
      {addMed && <MedSheet base={base} onClose={() => setAddMed(false)} />}
      {addWeight && <GrowthSheet base={base} height={false} onClose={() => setAddWeight(false)} />}
    </>
  );
}

function PetInfo({ group, pet, ctx }: { group: Group; pet: Pet & { id: string }; ctx: PCtx }) {
  const base = `groups/${group.id}/pets/${pet.id}`;
  const { data: details, loading } = useDetails(ctx.can.info.read ? base : null, pet, 'pets');
  if (ctx.can.info.read && loading) return null;
  return <PetInfoForm key={JSON.stringify(details)} group={group} pet={pet} ctx={ctx} details={details} />;
}

function PetInfoForm({ group, pet, ctx, details }: { group: Group; pet: Pet & { id: string }; ctx: PCtx; details: Record<string, string> }) {
  const toast = useToast();
  const { data: cares } = useCares(ctx.full ? group.id : undefined);
  const nav = useNavigate();
  const base = `groups/${group.id}/pets/${pet.id}`;
  const info = ctx.can.info;
  const [emoji, setEmoji] = useState(pet.emoji);
  const [main, setMain] = useState({ name: pet.name, birthDate: pet.birthDate ?? '' });
  const [f, setF] = useState({
    species: details.species ?? '',
    breed: details.breed ?? '',
    chip: details.chip ?? '',
    allergies: details.allergies ?? '',
    vet: details.vet ?? '',
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const setM = (k: keyof typeof main) => (e: React.ChangeEvent<HTMLInputElement>) => setMain({ ...main, [k]: e.target.value });
  const ref = doc(db, base);
  async function save() {
    if (ctx.full) await updateDoc(ref, { emoji, name: main.name.trim() || pet.name, birthDate: main.birthDate || null });
    if (info.write) await saveDetails(base, 'pets', f);
    toast({ text: 'Ficha guardada' });
  }
  async function remove() {
    if (!confirm(`¿Eliminar la ficha de ${pet.name}? Sus cuidados pasarán a ser de toda la casa.`)) return;
    for (const gid of Object.keys(pet.shares ?? {})) await setShare('pets', ctx.homeGroup!, pet.id, pet.shares, { id: gid, memberIds: [] }, null).catch(() => {});
    const batch = writeBatch(db);
    cares.filter((c) => c.petId === pet.id).forEach((c) => batch.update(doc(db, 'groups', group.id, 'cares', c.id), { petId: null, viewerIds: [], editorIds: [] }));
    await batch.commit();
    await deleteDoc(ref);
    nav(`/g/${ctx.viewGid}/mascotas`);
  }
  const group_ = pet.kind === 'group';
  const ro = !info.write;
  return (
    <>
      {ctx.full && (
        <div className="emoji-row" role="group" aria-label="Emoticono">
          {PET_EMOJIS.map((e) => (
            <button key={e} type="button" className={e === emoji ? 'on' : ''} aria-pressed={e === emoji} onClick={() => setEmoji(e)}>{e}</button>
          ))}
        </div>
      )}
      {!group_ && main.birthDate && <p className="muted">{age(main.birthDate)}</p>}
      <label className="field">Nombre<input className="input" value={main.name} onChange={setM('name')} readOnly={!ctx.full} /></label>
      {!group_ && <label className="field">Fecha de nacimiento<input type="date" className="input" value={main.birthDate} onChange={setM('birthDate')} readOnly={!ctx.full} /></label>}
      {info.read ? (
        <>
          <div className="row">
            <label className="field grow">Especie<input className="input" value={f.species} onChange={set('species')} placeholder={group_ ? 'Ej. Peces' : 'Ej. Gato'} readOnly={ro} /></label>
            {!group_ && <label className="field grow">Raza<input className="input" value={f.breed} onChange={set('breed')} placeholder="Ej. Común europeo" readOnly={ro} /></label>}
          </div>
          {!group_ && <label className="field">Nº de chip<input className="input" inputMode="numeric" value={f.chip} onChange={set('chip')} readOnly={ro} /></label>}
          <label className="field">Alergias o cosas a tener en cuenta<input className="input" value={f.allergies} onChange={set('allergies')} placeholder="Ninguna conocida" readOnly={ro} /></label>
          <label className="field">Veterinario<input className="input" value={f.vet} onChange={set('vet')} placeholder="Nombre y teléfono" readOnly={ro} /></label>
        </>
      ) : (
        <p className="faint">El resto de la ficha no se comparte con este CrewDesk.</p>
      )}
      {(ctx.full || info.write) && <button type="button" className="btn" onClick={save}>Guardar ficha</button>}
      {ctx.full && ctx.homeGroup && <ShareSection kind="pets" home={ctx.homeGroup} id={pet.id} name={pet.name} shares={pet.shares} />}
      {ctx.full && <button type="button" className="btn danger" onClick={remove}>Eliminar ficha</button>}
    </>
  );
}

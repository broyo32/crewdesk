import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { addDoc, collection, deleteDoc, doc, orderBy, query, serverTimestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useLive, useLiveDoc } from '../lib/hooks';
import { useCares, usePets, PET_EMOJIS } from '../lib/pets';
import { age } from '../lib/kids';
import { careStatus } from '../lib/cares';
import { today } from '../lib/time';
import { AddButton, DetailHeader, Icon, PageHeader, Sheet, useToast } from '../components/ui';
import { CareRow, CareSheet, sortCares } from '../components/Cares';
import { GrowthList, GrowthSheet, MedSheet, MedsDue, UpcomingFor } from '../components/Health';
import type { Care, Group, Growth, Pet } from '../lib/types';

// ---------- List: all care tasks + the animals ----------

export function Pets() {
  const group = useOutletContext<Group>();
  const { data: pets, loading } = usePets(group.id);
  const { data: cares } = useCares(group.id);
  const [adding, setAdding] = useState(false);
  const [careSheet, setCareSheet] = useState<{ care?: Care } | null>(null);
  const byId = (id: string | null) => pets.find((p) => p.id === id);
  const day = today();
  const pending = cares.filter((c) => careStatus(c, day) !== 'ok').length;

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
              {sortCares(cares, day).map((c) => <CareRow key={c.id} group={group} care={c} pet={byId(c.petId)} onEdit={() => setCareSheet({ care: c })} />)}
            </div>
          )}
        </section>
      )}

      {pets.length > 0 && (
        <section className="stack">
          <h2>Animales</h2>
          <div className="list">
            {pets.map((p) => {
              const own = cares.filter((c) => c.petId === p.id && careStatus(c, day) !== 'ok').length;
              return (
                <Link key={p.id} to={p.id} className="item" style={{ textDecoration: 'none' }}>
                  <span className="emoji-badge">{p.emoji}</span>
                  <span className="grow">
                    <b style={{ display: 'block' }}>{p.name}</b>
                    <span className="faint">{[p.kind === 'group' ? 'Grupo' : p.species || p.breed, p.birthDate ? age(p.birthDate) : ''].filter(Boolean).join(' · ') || 'Ficha'}</span>
                  </span>
                  {own > 0 && <span className="pill amber">{own} pendiente{own > 1 ? 's' : ''}</span>}
                  <Icon name="chevron" size={18} />
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {adding && <AddPet group={group} onClose={() => setAdding(false)} />}
      {careSheet && <CareSheet group={group} pets={pets} care={careSheet.care} onClose={() => setCareSheet(null)} />}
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

export function PetPage() {
  const group = useOutletContext<Group>();
  const { pid } = useParams();
  const { data: pet, loading } = useLiveDoc<Pet>(`groups/${group.id}/pets/${pid}`);
  const [tab, setTab] = useState<'cares' | 'health' | 'info'>('cares');
  if (loading) return null;
  if (!pet) return <Navigate to={`/g/${group.id}/mascotas`} replace />;
  const p = { ...pet, id: pid! };

  return (
    <main className="screen">
      <DetailHeader title={`${p.emoji} ${p.name}`} back={`/g/${group.id}/mascotas`} />
      <div className="seg">
        <button type="button" className={tab === 'cares' ? 'on' : ''} onClick={() => setTab('cares')}>Cuidados</button>
        <button type="button" className={tab === 'health' ? 'on' : ''} onClick={() => setTab('health')}>Salud</button>
        <button type="button" className={tab === 'info' ? 'on' : ''} onClick={() => setTab('info')}>Ficha</button>
      </div>
      {tab === 'cares' && <PetCares group={group} pet={p} />}
      {tab === 'health' && <PetHealth group={group} pet={p} />}
      {tab === 'info' && <PetInfo group={group} pet={p} />}
    </main>
  );
}

function PetCares({ group, pet }: { group: Group; pet: Pet }) {
  const { data: pets } = usePets(group.id);
  const { data: cares } = useCares(group.id);
  const [sheet, setSheet] = useState<{ care?: Care } | null>(null);
  const own = sortCares(cares.filter((c) => c.petId === pet.id));
  return (
    <section className="stack">
      <div className="row between">
        <h2>Sus cuidados</h2>
        <button type="button" className="btn small secondary" onClick={() => setSheet({})}>Añadir</button>
      </div>
      {own.length === 0 ? (
        <p className="empty tile">Nada todavía. Los cuidados de toda la casa (como los areneros) están en la pantalla de Mascotas.</p>
      ) : (
        <div className="list">{own.map((c) => <CareRow key={c.id} group={group} care={c} pet={pet} showPet={false} onEdit={() => setSheet({ care: c })} />)}</div>
      )}
      {sheet && <CareSheet group={group} pets={pets} care={sheet.care} petId={pet.id} onClose={() => setSheet(null)} />}
    </section>
  );
}

function PetHealth({ group, pet }: { group: Group; pet: Pet }) {
  const base = `groups/${group.id}/pets/${pet.id}`;
  const [addMed, setAddMed] = useState(false);
  const [addWeight, setAddWeight] = useState(false);
  const q = useMemo(() => query(collection(db, base, 'growth'), orderBy('date', 'desc')), [base]);
  const { data: growth } = useLive<Growth>(q, [q]);
  return (
    <>
      <UpcomingFor group={group} link={{ petId: pet.id }} emoji="💉" label="Veterinario, vacunas y desparasitación" empty="Nada programado. Añade la próxima vacuna o desparasitación y os llegará el aviso." />
      <MedsDue group={group} base={base} />
      <button type="button" className="btn secondary" onClick={() => setAddMed(true)}><Icon name="plus" size={18} /> Añadir medicación</button>
      <section className="stack">
        <div className="row between">
          <h2>Peso</h2>
          <button type="button" className="btn small secondary" onClick={() => setAddWeight(true)}>Añadir</button>
        </div>
        {growth.length === 0 ? <p className="empty tile">Sin pesos todavía</p> : <GrowthList list={growth} base={base} />}
      </section>
      {addMed && <MedSheet base={base} onClose={() => setAddMed(false)} />}
      {addWeight && <GrowthSheet base={base} height={false} onClose={() => setAddWeight(false)} />}
    </>
  );
}

function PetInfo({ group, pet }: { group: Group; pet: Pet }) {
  const toast = useToast();
  const { data: cares } = useCares(group.id);
  const nav = useNavigate();
  const [emoji, setEmoji] = useState(pet.emoji);
  const [f, setF] = useState({
    name: pet.name,
    species: pet.species ?? '',
    breed: pet.breed ?? '',
    birthDate: pet.birthDate ?? '',
    chip: pet.chip ?? '',
    allergies: pet.allergies ?? '',
    vet: pet.vet ?? '',
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const ref = doc(db, 'groups', group.id, 'pets', pet.id);
  async function save() {
    await updateDoc(ref, { ...f, emoji, name: f.name.trim() || pet.name, birthDate: f.birthDate || null });
    toast({ text: 'Ficha guardada' });
  }
  async function remove() {
    if (!confirm(`¿Eliminar la ficha de ${pet.name}? Sus cuidados pasarán a ser de toda la casa.`)) return;
    const batch = writeBatch(db);
    cares.filter((c) => c.petId === pet.id).forEach((c) => batch.update(doc(db, 'groups', group.id, 'cares', c.id), { petId: null }));
    await batch.commit();
    await deleteDoc(ref);
    nav(`/g/${group.id}/mascotas`);
  }
  const group_ = pet.kind === 'group';
  return (
    <>
      <div className="emoji-row" role="group" aria-label="Emoticono">
        {PET_EMOJIS.map((e) => (
          <button key={e} type="button" className={e === emoji ? 'on' : ''} aria-pressed={e === emoji} onClick={() => setEmoji(e)}>{e}</button>
        ))}
      </div>
      {!group_ && f.birthDate && <p className="muted">{age(f.birthDate)}</p>}
      <label className="field">Nombre<input className="input" value={f.name} onChange={set('name')} /></label>
      <div className="row">
        <label className="field grow">Especie<input className="input" value={f.species} onChange={set('species')} placeholder={group_ ? 'Ej. Peces' : 'Ej. Gato'} /></label>
        {!group_ && <label className="field grow">Raza<input className="input" value={f.breed} onChange={set('breed')} placeholder="Ej. Común europeo" /></label>}
      </div>
      {!group_ && (
        <>
          <label className="field">Fecha de nacimiento<input type="date" className="input" value={f.birthDate} onChange={set('birthDate')} /></label>
          <label className="field">Nº de chip<input className="input" inputMode="numeric" value={f.chip} onChange={set('chip')} /></label>
        </>
      )}
      <label className="field">Alergias o cosas a tener en cuenta<input className="input" value={f.allergies} onChange={set('allergies')} placeholder="Ninguna conocida" /></label>
      <label className="field">Veterinario<input className="input" value={f.vet} onChange={set('vet')} placeholder="Nombre y teléfono" /></label>
      <button type="button" className="btn" onClick={save}>Guardar ficha</button>
      <button type="button" className="btn danger" onClick={remove}>Eliminar ficha</button>
    </>
  );
}

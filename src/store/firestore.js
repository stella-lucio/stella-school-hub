// Firestore 저장소. 화면은 store.state만 읽고, 바꿀 때는 아래 함수를 부릅니다.
import {
  collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc, updateDoc, arrayUnion, arrayRemove, addDoc,
} from 'firebase/firestore';
import { FAMILY_ID } from '../config.js';
import { createState } from './state.js';

export function createFirestoreStore(db, user) {
  const { state, emit, onChange } = createState();
  const fam = doc(db, 'families', FAMILY_ID);
  const col = (name) => collection(fam, name);
  const unsubs = [];
  let listening = false;

  const stamp = () => ({ updatedAt: serverTimestamp() });

  function listenCollection(name, assign, onError) {
    unsubs.push(onSnapshot(col(name), (snap) => {
      assign(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      emit();
    }, onError));
  }

  function startChildListeners(role) {
    if (listening) return;
    listening = true;

    listenCollection('feeds', (docs) => {
      const feeds = {};
      for (const d of docs) feeds[d.id] = d.id === 'weather' ? d : d.days || {};
      state.feeds = feeds;
    });
    listenCollection('activities', (docs) => { state.activities = docs; });
    listenCollection('supplies', (docs) => {
      state.supplies = Object.fromEntries(docs.map((d) => [d.id, { items: d.items || [], checked: d.checked || {} }]));
    });
    listenCollection('calendarNotes', (docs) => {
      state.calendarNotes = Object.fromEntries(docs.map((d) => [d.id, d.text || '']));
    });
    if (role === 'parent') {
      listenCollection('deadlines', (docs) => { state.deadlines = docs; });
    }
  }

  /** 가족 문서를 구독합니다. 구성원이 아니면 onDenied가 불립니다. */
  function start({ onDenied } = {}) {
    unsubs.push(onSnapshot(fam, (snap) => {
      if (!snap.exists()) {
        onDenied?.('missing');
        return;
      }
      const data = snap.data();
      const me = data.members?.[user.email];
      if (!me) {
        onDenied?.('not-member');
        return;
      }
      state.family = { name: data.name || '우리 가족', members: data.members || {} };
      state.settings = data.settings || {};
      state.me = { email: user.email, ...me };
      state.ready = true;
      startChildListeners(me.role);
      emit();
    }, (err) => {
      onDenied?.(err.code === 'permission-denied' ? 'not-member' : err.message);
    }));
  }

  function stop() {
    unsubs.splice(0).forEach((u) => u());
  }

  return {
    state,
    onChange,
    start,
    stop,
    demo: false,

    async saveSettings(settings) {
      await updateDoc(fam, { settings, ...stamp() });
    },
    async saveMembers(members) {
      await updateDoc(fam, { members, ...stamp() });
    },

    async saveActivity(activity) {
      const { id, ...rest } = activity;
      if (id) await setDoc(doc(col('activities'), id), { ...rest, ...stamp() });
      else await addDoc(col('activities'), { ...rest, ...stamp() });
    },
    async deleteActivity(id) {
      await deleteDoc(doc(col('activities'), id));
    },

    async saveDeadline(deadline) {
      const { id, dday, ...rest } = deadline;
      if (id) await setDoc(doc(col('deadlines'), id), { ...rest, ...stamp() });
      else await addDoc(col('deadlines'), { done: false, ...rest, ...stamp() });
    },
    async setDeadlineDone(id, done) {
      await updateDoc(doc(col('deadlines'), id), { done, ...stamp() });
    },
    async deleteDeadline(id) {
      await deleteDoc(doc(col('deadlines'), id));
    },

    async addSupplies(ymd, names, source = '') {
      const items = names.map((name) => ({ id: Math.random().toString(36).slice(2, 10), name, source }));
      await setDoc(doc(col('supplies'), ymd), { items: arrayUnion(...items), ...stamp() }, { merge: true });
    },
    async removeSupply(ymd, item) {
      await updateDoc(doc(col('supplies'), ymd), { items: arrayRemove(item), ...stamp() });
    },
    async setSupplyChecked(ymd, key, checked) {
      const ref = doc(col('supplies'), ymd);
      const existing = state.supplies[ymd];
      if (existing) {
        await updateDoc(ref, { [`checked.${key}`]: checked, ...stamp() });
      } else {
        await setDoc(ref, { items: [], checked: { [key]: checked }, ...stamp() });
      }
    },

    async saveCalendarNote(ymd, text) {
      if (text.trim()) await setDoc(doc(col('calendarNotes'), ymd), { text: text.trim(), ...stamp() });
      else await deleteDoc(doc(col('calendarNotes'), ymd));
    },

    async logInbox(entry) {
      await addDoc(col('inbox'), { ...entry, createdAt: serverTimestamp() });
    },
  };
}

import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { stop } from './lib/audio'
import { get, put, useStore } from './lib/store'
import { wordIndex } from './lib/course'
import { go, useHash } from './ui/bits'
import { Rest } from './ui/Rest'
import { Course, Exam, Home, LessonPage, Review } from './pages/Learn'
import { KanaPage, KanaTest, WritePage } from './pages/Kana'
import { Money, Notes, Packing, Sos, Trip } from './pages/Trip'
import { Drill, More, Price, SpeakPage } from './pages/More'
import { MockExam, N4Drill, N4Home, TextPage } from './pages/N4'
import { backKey, native } from './lib/native'
import { addPackedSongs } from './lib/songfile'
import { startAuto } from './lib/auto'
import { initScale, setSize } from './lib/scale'
import { dropOldData } from './lib/offline'
import { FolkPage, Import, MySongPage, SongPack, Songs } from './pages/Songs'
import { Settings } from './pages/Settings'

const TABS: [string, string][] = [['', '今天'], ['course', '課程'], ['kana', '五十音'], ['songs', '歌曲'], ['talk', '旅行']]
function App() {
  const { set } = useStore(), h = useHash(), [p, id = ''] = h.split('/')
  useEffect(() => { setSize(set.size) }, [set.size])
  useEffect(() => { if (p !== 'write') stop() }, [h])
  const page = p === 'lesson' ? <LessonPage key={id} id={id} /> : p === 'exam' ? <Exam key={id} n={+id} /> : p === 'review' ? <Review /> : p === 'course' ? <Course /> : p === 'kana' ? <KanaPage kata={id === 'k'} /> : p === 'kanatest' ? <KanaTest /> : p === 'write' ? <WritePage key={id} ch={id} /> : p === 'songs' ? <Songs /> : p === 'song' ? <SongPack id={id} /> : p === 'folk' ? <FolkPage id={id} /> : p === 'import' ? <Import id={id} /> : p === 'my' ? <MySongPage key={id} id={id} /> : p === 'talk' ? <Trip /> : p === 'notes' ? <Notes /> : p === 'sos' ? <Sos /> : p === 'money' ? <Money /> : p === 'pack' ? <Packing /> : p === 'more' ? <More /> : p === 'speak' ? <SpeakPage /> : p === 'n4' ? <N4Home /> : p === 'n4d' ? <N4Drill key={id} id={id} /> : p === 'text' ? <TextPage key={id} id={id} /> : p === 'mock' ? <MockExam /> : p === 'price' ? <Price /> : p === 'drill' ? <Drill key={id} id={id} /> : p === 'set' ? <Settings /> : <Home />
  const tab = p === 'write' ? 'kana' : ['notes', 'sos', 'money', 'pack'].includes(p) ? 'talk' : p === 'more' || p === 'price' || p === 'n4' ? '' : ['song', 'folk', 'my', 'import'].includes(p) ? 'songs' : p === 'lesson' ? 'course' : p === 'review' ? '' : p
  return <>{page}{!['lesson', 'review', 'exam', 'drill', 'n4d', 'text', 'mock', 'kanatest', 'speak'].includes(p) && <nav className="tabs">{TABS.map(([k, t]) => <button key={k} aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)}>{t}</button>)}</nav>}<Rest /></>
}
// 課程改版後不再使用的複習卡清掉,避免一直排在待複習裡
{ const c = get().cards, old = Object.keys(c).filter(k => k[0] === 'w' && !c[k].z && !wordIndex.has(k.slice(2))); if (old.length) put({ cards: Object.fromEntries(Object.entries(c).filter(([k]) => !old.includes(k))) }) }
initScale()
backKey()
startAuto()
dropOldData().catch(() => {})
if (native) addPackedSongs().catch(() => {})
navigator.storage?.persist?.().catch(() => {})
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)

import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { stop } from './lib/audio'
import { get, put, useStore } from './lib/store'
import { wordIndex } from './lib/course'
import { go, useHash } from './ui/bits'
import { Rest } from './ui/Rest'
import { Course, Exam, Home, LessonPage, Review } from './pages/Learn'
import { KanaPage, WritePage } from './pages/Kana'
import { Talk } from './pages/Talk'
import { FolkPage, Import, MySongPage, SongPack, Songs } from './pages/Songs'
import { Settings } from './pages/Settings'

const TABS: [string, string][] = [['', '今天'], ['course', '課程'], ['kana', '五十音'], ['songs', '歌曲'], ['talk', '會話']]
function App() {
  const { set } = useStore(), h = useHash(), [p, id = ''] = h.split('/')
  useEffect(() => { document.documentElement.dataset.size = String(set.size) }, [set.size])
  useEffect(() => { if (p !== 'write') stop() }, [h])
  const page = p === 'lesson' ? <LessonPage key={id} id={id} /> : p === 'exam' ? <Exam key={id} n={+id} /> : p === 'review' ? <Review /> : p === 'course' ? <Course /> : p === 'kana' ? <KanaPage kata={id === 'k'} /> : p === 'write' ? <WritePage key={id} ch={id} /> : p === 'songs' ? <Songs /> : p === 'song' ? <SongPack id={id} /> : p === 'folk' ? <FolkPage id={id} /> : p === 'import' ? <Import id={id} /> : p === 'my' ? <MySongPage key={id} id={id} /> : p === 'talk' ? <Talk /> : p === 'set' ? <Settings /> : <Home />
  const tab = p === 'write' ? 'kana' : ['song', 'folk', 'my', 'import'].includes(p) ? 'songs' : p === 'lesson' ? 'course' : p === 'review' ? '' : p
  return <>{page}{!['lesson', 'review', 'exam'].includes(p) && <nav className="tabs">{TABS.map(([k, t]) => <button key={k} aria-current={tab === k ? 'page' : undefined} onClick={() => go(k)}>{t}</button>)}</nav>}<Rest /></>
}
// 課程改版後不再使用的複習卡清掉,避免一直排在待複習裡
{ const c = get().cards, old = Object.keys(c).filter(k => k[0] === 'w' && !c[k].z && !wordIndex.has(k.slice(2))); if (old.length) put({ cards: Object.fromEntries(Object.entries(c).filter(([k]) => !old.includes(k))) }) }
navigator.storage?.persist?.().catch(() => {})
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)

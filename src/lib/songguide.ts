import raw from '../data/song-guides.json'
import type { Guide } from './store'

const guides = raw as { title: string; artist: string; guide: Guide }[]

/** 歌名和歌手都相同才使用這首歌的解說。 */
export function songGuide(title: string, artist: string): Guide | undefined {
  return guides.find(song => song.title === title && song.artist === artist)?.guide
}

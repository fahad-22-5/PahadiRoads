import { useAutoQuality } from './core/useAutoQuality.ts'
import { Scene } from './Scene.tsx'
import { Garage } from './ui/Garage.tsx'
import { Passport } from './ui/Passport.tsx'
import { Photo } from './ui/Photo.tsx'
import { Rest } from './ui/Rest.tsx'
import { Debug } from './ui/Debug.tsx'
import { Hud } from './ui/Hud.tsx'
import { LessonCard } from './ui/LessonCard.tsx'
import { Arrival, Places } from './ui/Places.tsx'
import { Touch } from './ui/Touch.tsx'
import { Loading, Menu, Notice, Title } from './ui/Overlays.tsx'

export function App() {
  useAutoQuality()
  return (
    <>
      <Scene />
      <Loading />
      <Hud />
      <Touch />
      <LessonCard />
      <Title />
      <Menu />
      <Garage />
      <Arrival />
      <Places />
      <Rest />
      <Passport />
      <Photo />
      <Debug />
      <Notice />
    </>
  )
}

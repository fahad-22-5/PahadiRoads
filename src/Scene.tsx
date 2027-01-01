import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Component, Suspense, use, useEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { covered } from './life/hull.ts'
import { Look } from './bike/Look.ts'
import { CameraRig } from './bike/CameraRig.ts'
import { lookBehind } from './bike/mirrors.ts'
import { BikeStand, REST } from './bike/bikeModel.ts'
import { BIKES } from './bike/spec.ts'
import { RideAudio } from './audio/RideAudio.ts'
import { listen } from './audio/listen.ts'
import { stayAwake } from './core/awake.ts'
import { look, useGarage } from './core/garage.ts'
import { Input, type Action } from './core/input.ts'
import { handsOn } from './core/modes.ts'
import { engagement } from './bike/drivetrain.ts'
import { spot, STEPS } from './core/lesson.ts'
import { endLesson, KEEP_BEHIND, LOOKAHEAD, loop, origin, perf, ride, saveRide, school } from './core/ride.ts'
import { Feel } from './core/rumble.ts'
import { enter as waitFor } from './core/progress.ts'
import { rushOf, smearOf, speed, STILL } from './core/rush.ts'
import { useUi, type CameraMode, type Quality } from './core/store.ts'
import Effects from './Effects.tsx'
import { Garage } from './garage/Garage.ts'
import { loadRegion, loadRide, regionReady, rest } from './render/assets.ts'
import { atmos, createSky } from './render/atmosphere.ts'
import { detail } from './render/ground.ts'
import { banks, follow } from './render/banks.ts'
import { Daylight } from './render/Daylight.ts'
import { adapt } from './render/Eyes.ts'
import { exposure } from './render/Grade.ts'
import { drip } from './render/visor.ts'
import { Precipitation } from './render/Precipitation.ts'
import { Marks } from './render/Marks.ts'
import { Splash } from './render/Splash.ts'
import { Falls } from './world/Falls.ts'
import { SnowWalls } from './world/SnowWalls.ts'
import { Tea } from './world/Tea.ts'
import { Life } from './life/Life.ts'
import { PhotoRig } from './bike/PhotoRig.ts'
import { note, stamp, usePassport, type Wish } from './core/passport.ts'
import { burn, KERB, nextStop, rollIn, type Stop } from './core/stops.ts'
import { Train } from './world/Train.ts'
import { Lamps } from './world/Lamps.ts'
import { TileManager } from './world/TileManager.ts'
import { RoadView } from './world/RoadView.ts'
import { River } from './world/River.ts'
import { Verge } from './world/Verge.ts'
import { Crags } from './world/Crags.ts'
import { Shade, SUN_REACH } from './render/Shade.ts'
import { sharpen } from './render/surfaces.ts'
import { Scatter } from './world/Scatter.ts'
import { damp, smoothstep } from './world/noise.ts'
import type { Region } from './world/regions.ts'
import type { World } from './world/World.ts'
import { LANE, type Bike } from './bike/physics.ts'

/** `pixels` is in millions: sharp screens are drawn a little softer rather than slower. */
const TIERS: Record<Quality, { dpr: number; pixels: number; shadow: number; reach: number; trees: number; near: number; verge: number; tea: number; drops: number }> = {
  low: { dpr: 1, pixels: 1.1, shadow: 0, reach: 0, trees: 420, near: 32, verge: 30, tea: 0, drops: 0.35 },
  medium: { dpr: 1.25, pixels: 1.7, shadow: 1024, reach: 55, trees: 620, near: 45, verge: 55, tea: 45, drops: 0.7 },
  high: { dpr: 1.75, pixels: 2.2, shadow: 2048, reach: 62, trees: 1080, near: 60, verge: 85, tea: 72, drops: 1 },
  ultra: { dpr: 2, pixels: 3.9, shadow: 4096, reach: 72, trees: 1450, near: 92, verge: 115, tea: 100, drops: 1 },
}
/** Regions are fetched when the road ahead comes within this many metres of them. */
const SIGHT = 2600

const CAMERAS: CameraMode[] = ['handlebar', 'chase', 'cinematic']

const headlightOn = (choice: 'auto' | 'on' | 'off') => (choice === 'auto' ? ride.climate.dim : choice === 'on')

/** Is the rider on the road, with nothing open in front of it? */
const riding = () => {
  const s = useUi.getState()
  return !(s.loading || s.menu || s.garage || s.places || s.photo || s.passport || s.rest)
}

function Ride() {
  const { scene, camera, gl } = useThree()
  // Reading back the compiler's messages makes the browser wait for it, so only while developing.
  gl.debug.checkShaderErrors = import.meta.env.DEV
  const quality = useUi((s) => s.quality)
  const tier = TIERS[quality]

  const assets = use(loadRide(ride.bike.spec.id, ride.world.journey.wanted(ride.bike.z, 1200), quality === 'low'))
  const parts = useMemo(() => {
    const { world, resume } = ride
    const tiles = new TileManager(world, resume)
    const sun = new THREE.DirectionalLight(0xffffff, 1)
    const fill = new THREE.HemisphereLight(0xffffff, 0xffffff, 1)
    const daylight = new Daylight(gl, scene, sun, fill)
    const shade = new Shade()
    const falling = new Precipitation()
    const lamps = new Lamps(world)
    const { owned } = useGarage.getState()
    const stand = new BikeStand(assets.bike, assets.rider, look(owned, owned.current), (id, ok) => {
      if (!ok) useUi.getState().set({ notice: `The ${BIKES[id as keyof typeof BIKES].name} could not be loaded. Check your connection, then choose it again.` })
    })
    const garage = new Garage(gl, scene, sun, fill, stand, ride.bike.spec)
    const root = new THREE.Group()
    const sky = createSky()
    const road = new RoadView(world, tiles, assets.world, Math.min(8, gl.capabilities.getMaxAnisotropy()), quality === 'low')
    const scatter = new Scatter(tiles, assets.world)
    const crags = new Crags(world, assets.world)
    const verge = new Verge(world, tiles, assets.world)
    const river = new River(world)
    const falls = new Falls(world)
    const walls = new SnowWalls(world)
    const tea = new Tea(world, tiles)
    const train = new Train(world)
    const life = new Life(world)
    const splash = new Splash()
    const marks = new Marks()
    tea.adopt(assets.world)
    train.adopt(assets.world)
    life.adopt(assets.world)
    const rig = new CameraRig()
    rig.covered = (x, z, near) => covered(ride.world, life.traffic.cars, ride.bike.s, x, z, near)
    const outside = [sky, tiles.group, road.group, scatter.group, crags.group, verge.mesh, river.mesh, falls.mesh, walls.mesh, tea.group, train.group, life.group, splash.mesh, marks.mesh, falling.group]
    root.add(...outside, lamps.group, sun, sun.target, shade.near, shade.near.target, shade.far, shade.far.target, fill, stand.root, garage.group)
    return { world, tiles, sun, shade, daylight, falling, lamps, stand, garage, outside, root, road, scatter, crags, verge, river, falls, walls, tea, train, life, splash, marks, rig, photo: new PhotoRig(gl.domElement), eyes: new Look(gl.domElement, riding), audio: new RideAudio(ride.bike.spec, world.seed) }
  }, [gl, scene, assets])

  useEffect(() => {
    const { root, tiles, road, scatter, crags, verge, river, falls, walls, tea, train, life, splash, marks, stand, garage, outside, audio, rig, photo, eyes, daylight, shade, falling, lamps } = parts
    scene.add(root)
    tiles.extendRoad(ride.bike.s + LOOKAHEAD, 0)

    const ui = useUi.getState
    const say = (word: string) => {
      loop.word = word
      loop.wordUntil = loop.time + 1.8
    }
    /** The rider's boot on the gear lever. */
    const kick = (by: 1 | -1, half: boolean) => {
      const { box, v, spec } = ride.bike
      const done = box?.change(by, v, spec.wheelRadius, half)
      if (done === 'crunch') say(by > 0 || half ? 'Crunch. Clutch in, or throttle shut' : 'Crunch. Clutch in to change down')
      else if (done === 'overrev') say('Too fast for that gear')
      else if (done !== 'none') loop.wordUntil = 0
    }
    const act = (a: Action) => {
      const s = ui()
      if (a === 'start') return s.set({ title: false })
      if (a === 'back') {
        // Whatever lies on top is put away first.
        if (s.garage) s.set({ garage: false })
        else if (s.places) s.set({ places: false })
        else if (s.photo) s.set({ photo: false })
        else if (s.passport) s.set({ passport: false })
        else if (s.controls) s.set({ controls: false })
        else if (s.menu) s.set({ menu: false })
        else s.set({ rest: null })
        return
      }
      if (a === 'mute') return s.set({ muted: !s.muted })
      if (school) {
        // One thing at a time: the garage, the journeys and the rest wait until the lesson is over.
        if (a === 'places' || a === 'stop') return s.menu ? undefined : school.card.step < STEPS.length ? school.skip() : endLesson()
        if (a === 'garage' || a === 'passport' || a === 'photo' || a === 'auto') return s.set({ notice: 'That can wait until after the lesson.' })
      }
      if (a === 'garage') return s.loading ? undefined : s.set({ garage: !s.garage, menu: false, places: false, title: false })
      // Only the way out works in the garage; the rest are riding controls.
      if (s.garage) return a === 'menu' ? s.set({ garage: false }) : undefined
      // While a picture is being framed the keys move the camera.
      if (a === 'photo') return s.loading ? undefined : s.set({ photo: !s.photo, menu: false, places: false, passport: false, title: false })
      if (s.photo) return a === 'menu' ? s.set({ photo: false }) : undefined
      if (a === 'places') return s.set({ places: !s.places, menu: false, passport: false, title: false })
      if (s.places) return a === 'menu' ? s.set({ places: false }) : undefined
      if (a === 'passport') return s.set({ passport: !s.passport, menu: false, title: false })
      if (s.passport) return a === 'menu' ? s.set({ passport: false }) : undefined
      const { bike } = ride
      if (a === 'camera') s.set({ camera: CAMERAS[(CAMERAS.indexOf(s.camera) + 1) % 3] })
      else if (a === 'headlight') s.set({ headlight: headlightOn(s.headlight) ? 'off' : 'on' })
      else if (a === 'auto') s.set({ auto: !s.auto, title: false, rest: null })
      else if (a === 'up' || a === 'down') {
        if (bike.box) kick(a === 'up' ? 1 : -1, false)
        else if (s.riding !== 'easy') bike.change(a === 'up' ? 1 : -1)
        else s.set({ notice: 'The gearbox is changing by itself. Choose Semi or Manual in the settings to change gear yourself.' })
      } else if (a === 'half-up' || a === 'half-down') kick(a === 'half-up' ? 1 : -1, true)
      else if (a === 'neutral') kick(bike.box?.gear === 2 ? -1 : 1, true)
      else if (a === 'starter') {
        const { box } = bike
        loop.woke = !!box && !box.on && box.start()
        if (box && !box.on && !loop.woke && !box.cranking) say('Pull the clutch, or find neutral, to start')
      } else if (a === 'kill') {
        if (bike.box?.on && !loop.woke) bike.box.kill()
      } else if (a === 'signal-left' || a === 'signal-right') {
        const way = a === 'signal-left' ? -1 : 1
        loop.signal = loop.signal === way ? 0 : way
        loop.signalAt = loop.time
      } else if (a === 'debug') s.set({ debug: !s.debug })
      else if (a === 'lost') {
        if (!s.menu && !s.garage) s.set({ menu: true, title: false, places: false, notice: 'The controller has gone quiet, so the ride is waiting. Reconnect it and carry on.' })
      } else if (a === 'cruise') {
        if (!s.auto && !s.rest && !bike.box) bike.hold()
      } else if (a === 'stop') {
        if (s.rest) s.set({ rest: null })
        else if (loop.stop) loop.stop = null
        else if (loop.next) {
          loop.stop = loop.next
          s.set({ title: false })
        } else s.set({ notice: 'Nowhere to pull over just here. There is a chai stall, a shrine or a view every few kilometres.' })
      }
      else if (a === 'menu') s.set(s.controls ? { controls: false } : { menu: !s.menu, title: false })
      else if (a === 'reset' && bike.crashed === 0) {
        s.set({ rest: null })
        loop.stop = null
        bike.crashed = 1e-6
      }
    }
    let told = false
    const input = new Input(act, () => {
      audio.start()
      if (told || useUi.getState().device !== 'pad') return
      told = true
      // Browsers do not count a controller as permission to make a noise.
      setTimeout(() => audio.held && useUi.getState().set({ notice: 'The browser is holding the sound back. Click once, or press any key, to hear the engine.' }), 1500)
    })
    const pressed = (e: Event) => act((e as CustomEvent<Action>).detail)
    addEventListener('ride-action', pressed)
    const sleep = stayAwake()
    loop.input = input

    // ---- the garage: opens once its model has arrived, and closes on the bike the rider owns
    const enter = () => {
      if (!ui().garage) return
      loop.fade = 1
      lamps.douse()
      garage.enter(outside)
      shade.outdoors = false
      const g = useGarage.getState()
      garage.start(look(g.owned, g.view).spec)
    }
    const leave = () => {
      const { owned } = useGarage.getState()
      useGarage.setState({ view: owned.current, trying: null })
      const b = ride.bike
      b.spec = BIKES[owned.current]
      b.gear = Math.min(b.gear, b.spec.gears.length - 1)
      audio.tune(b.spec)
      if (!garage.inside) return
      loop.fade = 1
      garage.leave(camera as THREE.PerspectiveCamera)
      shade.outdoors = true
      daylight.resume()
      rig.snap()
      saveRide()
    }
    const doors = useUi.subscribe((s, was) => {
      // However the settings were closed, they open on their first page.
      if (!s.menu && s.controls) s.set({ controls: false })
      if (s.photo !== was.photo) {
        if (s.photo) photo.enter(camera as THREE.PerspectiveCamera, origin.x, origin.z, ride.bike)
        else {
          photo.leave()
          daylight.resume()
        }
      }
      if (s.garage === was.garage) return
      if (!s.garage) return leave()
      garage.open().then(enter, (e: unknown) => {
        console.error(e)
        s.set({ garage: false, notice: 'The garage could not be loaded. Check your connection and try again.' })
      })
    })
    const choices = useGarage.subscribe((g, was) => {
      const l = look(g.owned, g.view, g.trying)
      stand.show(l)
      if (!ui().garage || (g.view === was.view && g.revs === was.revs)) return
      audio.tune(l.spec)
      garage.start(l.spec)
    })
    const save = () => saveRide()
    const timer = setInterval(save, 5000)
    addEventListener('pagehide', save)
    if (import.meta.env.DEV) {
      Object.assign(window, {
        __ride: { ...ride, tiles, road, scatter, crags, verge, river, falls, walls, tea, train, life, rig, photo, daylight, lamps, falling, stand, garage, shop: useGarage, saveRide, loop, audio, origin, perf, ui: useUi, gl, scene, camera, atmos, THREE,
          warp(s: number, v = 14) {
            ride.world.ensure(s + LOOKAHEAD, 0)
            tiles.extendRoad(s + LOOKAHEAD, 0)
            ride.bike.place(ride.world, s, v)
            loop.stop = null
            rig.snap()
          } },
      })
    }
    return () => {
      clearInterval(timer)
      doors()
      choices()
      removeEventListener('pagehide', save)
      input.dispose()
      removeEventListener('ride-action', pressed)
      sleep()
      audio.dispose()
      scene.remove(root)
      daylight.dispose()
      shade.dispose()
      falling.dispose()
      lamps.dispose()
      tiles.dispose()
      road.dispose()
      scatter.dispose()
      crags.dispose()
      verge.dispose()
      river.dispose()
      for (const p of [falls, walls, tea, train, life, photo, eyes, splash, marks]) p.dispose()
      garage.dispose()
      stand.dispose()
    }
  }, [parts, scene, gl, camera])

  /** Frames drawn since the shaders were ready. Below 0 they are not, and nothing is drawn: one early frame would freeze the page until all of them are done. */
  const curtain = useRef(-2)

  useEffect(() => {
    const { sun, shade, tiles, road, scatter, crags, verge, tea, falling, lamps, life } = parts
    falling.density = tier.drops
    lamps.pools = tier.shadow > 0
    life.painted = tier.shadow === 0
    life.fine = { ultra: 1.2, high: 1, medium: 0.75, low: 0.45 }[quality]
    sun.castShadow = tier.shadow > 0
    shade.tier = tier.shadow > 1500 ? 3 : tier.shadow > 0 ? 2 : 0
    tiles.scatterRadius = tier.trees
    scatter.nearDist = tier.near
    verge.reach = tier.verge
    tea.reach = tier.tea
    road.stones = quality !== 'low'
    crags.ahead = quality === 'low' ? 260 : 720
    tiles.coarse = quality === 'low' ? 0.66 : quality === 'medium' ? 0.82 : 1
    road.thrift = quality === 'low' ? 0.55 : quality === 'medium' ? 0.8 : 1
    detail.uDetail.value = quality === 'low' ? 0 : 1
    // Medium smooths edges after the fact, so leaves need hard ones.
    scatter.smooth = verge.smooth = road.smooth = tea.smooth = quality !== 'medium'
    if (tier.shadow > 0) {
      sun.shadow.map?.dispose()
      sun.shadow.map = null
      sun.shadow.mapSize.set(tier.shadow, tier.shadow)
      const c = sun.shadow.camera
      c.left = c.bottom = -tier.reach
      c.right = c.top = tier.reach
      c.near = 1
      c.far = SUN_REACH
      c.updateProjectionMatrix()
      // A bias any larger parts everything from its own shadow.
      sun.shadow.bias = -0.0001
      sun.shadow.normalBias = tier.shadow > 1500 ? 0.05 : 0.09
      sun.shadow.radius = 1.1
    }
    // Another quality means other shaders. Drawing with them at once would freeze the ride for as long as the driver needs,
    // so the loading screen comes back while they are prepared.
    if (curtain.current > 1) {
      curtain.current = -2
      scatter.rehearsing = life.rehearsing = true
      useUi.getState().set({ loading: true })
    }
  }, [parts, tier, quality])

  /** Has the graphics driver prepare every shader on its own threads, without holding up the page. */
  const readyShaders = () => {
    // The whole scene: given only a part of it, three would count that part's lights twice and prepare shaders nobody uses.
    if (quality === 'low') return gl.compileAsync(scene, camera)
    // Shaders differ between the screen and the picture that the effects work on, so compile for the latter.
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })
    const before = gl.getRenderTarget()
    gl.setRenderTarget(target)
    const done = gl.compileAsync(scene, camera).finally(() => target.dispose())
    gl.setRenderTarget(before)
    return done
  }

  /** Brings in the buildings and plants of a region the road is coming to, and has their shaders ready before they are seen. */
  const fetchRegion = (r: Region) => {
    const { scatter, tea, train } = parts
    loadRegion(r, quality === 'low').then(() => {
      const fresh = scatter.adopt(assets.world, true)
      tea.adopt(assets.world)
      train.adopt(assets.world)
      // Drawn any sooner, they would freeze the ride until the graphics driver is done with them.
      if (fresh) void readyShaders().finally(() => scatter.release())
    }, (e: unknown) => {
      console.error(e)
      // Ride on, and ask again in a while.
      loop.askAt = loop.time + 12
    })
  }

  useFrame((state, raw) => {
    // Models may arrive between the first frame and the effect that wires up controls.
    if (!loop.input) return
    const { world, tiles, road, scatter, crags, verge, river, falls, walls, tea, train, life, splash, marks, stand, garage, sun, shade, rig, photo, eyes, audio, daylight, falling, lamps } = parts
    const { climate } = ride
    const ui = useUi.getState()
    const b = ride.bike
    const cam = state.camera as THREE.PerspectiveCamera
    const dt = Math.min(raw, 0.1)
    const t = (loop.time += dt)
    perf.ms += (raw * 1000 - perf.ms) * 0.05
    perf.fps = 1000 / perf.ms

    if (garage.inside) loop.input.poll()
    // A controller may just have closed the garage: then this frame already belongs to the road.
    banks.on = !garage.inside
    if (garage.inside) {
      loop.fade -= loop.fade * damp(4, dt)
      garage.update(dt, t, cam, audio.tuned)
      audio.update(dt, garage.engine, false, garage.indoors(listen(world, b, climate, train.sound, life.sound, loop.rung)), { volume: ui.muted ? 0 : ui.volume, music: ui.music * 0.6, duck: 1, engine: garage.running })
      return
    }
    const { model } = stand
    const paused = ui.menu || ui.garage || ui.places || ui.photo || ui.passport

    // ---- controls: any riding input takes over from auto-ride
    const engine = handsOn(ui.riding, b.spec, ui.device)
    loop.input.byHand = !!engine
    loop.input.away = !!b.box && b.box.gear > 0 && Math.abs(b.v) < 2.5
    const c = loop.input.poll()
    const wants = Math.abs(c.steer) > 0.2 || (c.clutch ?? 0) > 0.2 || c.throttle > 0.2 || c.brake > 0.2 || (c.rear ?? 0) > 0.2
    if (wants && !paused && !ui.loading) {
      loop.stop = null
      if (ui.title || ui.auto || ui.rest) ui.set({ title: false, auto: false, rest: null })
    }
    const horn = c.horn && !paused
    const { stop } = loop
    const guided = ui.auto || !!stop

    // ---- ride
    if (!ui.loading && !paused) {
      train.update(dt, t, b, origin.x, origin.z, life.traffic.cars)
      // Works out what is ahead and how fast it is safe to go; the bike itself does the slowing down.
      if (school) {
        b.clear = Infinity
        b.line = LANE
      } else life.think(dt, b, horn, guided && !ui.rest, (at, dir) => train.limit(at, dir, at.half - 1, 1.2 + Math.min(0.8, at.wide)))
      b.manual = ui.riding !== 'easy'
      // Auto-ride and a rest at a stall leave the clutch to the bike. The rider gets it back on whatever is happening.
      b.handOver(ui.auto || loop.stop || ui.rest ? null : engine)
      b.aids = { stall: ui.antiStall, blip: ui.autoBlip, hill: ui.hillHold }
      if (school) teach(dt, b)
      b.slick = Math.max(climate.wet * 0.75, climate.lying)
      b.starved = ride.fuel <= 0
      if (ui.rest) {
        c.throttle = c.steer = 0
        c.brake = 1
      } else if (stop) {
        const gap = stop.s - b.s
        b.line = KERB
        b.clear = Math.min(b.clear, rollIn(gap))
        if (gap < -6) loop.stop = null
        else if (gap < 1.2 && b.v < 0.35) arrive(stop, b.z)
      }
      if (guided && !ui.rest) b.autopilot(world, c)
      const from = b.distance
      b.update(dt, c, world, guided && !ui.rest, ui.assist)
      life.settle(b)
      if (!school) keepBook(b, (b.distance - from) / 1000, world, life, climate.night, guided)
    }
    loop.next = paused || ui.rest || stop || school ? null : nextStop(world, b)
    if (b.crashed > 0.75) {
      // Behind the fade: back in lane, already rolling.
      b.place(world, b.s, 6)
      rig.snap()
    }
    const dark = b.crashed > 0 || !!school?.wish
    loop.fade += ((dark ? 1 : 0) - loop.fade) * damp(dark ? 7 : 3.5, dt)
    if (school?.wish && loop.fade > 0.97) {
      const at = spot(school.wish, b.s)
      if (!school.placed) {
        world.ensure(at + LOOKAHEAD, b.s - KEEP_BEHIND)
        tiles.extendRoad(at + LOOKAHEAD, b.s - KEEP_BEHIND)
        b.place(world, at)
        rig.snap()
        school.placed = true
        school.hold = school.wish === 'hill'
      } else if (tiles.pendingNear === 0) school.arrived(b.s)
    }

    // ---- time and weather
    climate.enter(world.journey.main(b.z).weather)
    climate.update(dt, school ? 'clear' : ui.weather, !school && ui.flow && !ui.loading && !paused, ui.menu)
    daylight.update(climate, dt, { journey: world.journey, z: b.z }, ui.menu || ui.photo)
    tiles.shadows = road.shadows = crags.shadows = life.shadows = !daylight.faint
    const lit = headlightOn(ui.headlight)
    // Once the light outside agrees with the rider's choice, go back to automatic.
    if (ui.headlight !== 'auto' && climate.dim === lit) ui.set({ headlight: 'auto' })
    loop.lamp += ((c.beam && !paused ? 1.8 : lit ? 1 : 0) - loop.lamp) * damp(9, dt)

    // ---- keep the road, terrain and forest around the rider
    if (b.s + LOOKAHEAD - 200 > world.lastS) {
      world.ensure(b.s + LOOKAHEAD, b.s - KEEP_BEHIND)
      tiles.extendRoad(b.s + LOOKAHEAD, b.s - KEEP_BEHIND)
    }
    if (Math.abs(b.x - origin.x) > 700 || Math.abs(b.z - origin.z) > 700) {
      origin.x = Math.round(b.x / 512) * 512
      origin.z = Math.round(b.z / 512) * 512
      shade.spoil()
    }
    const ox = origin.x
    const oz = origin.z
    tiles.update(b.x, b.z, b.s, ox, oz)
    road.update(b.s, b.x, b.z, ox, oz)
    crags.update(b.s, rig.x, rig.z, ox, oz)
    river.update(b.z, ox, oz)
    falls.update(b.x, b.z, ox, oz)
    walls.update(b.s, ox, oz)
    const nose = b.yaw + b.slide
    const damped = climate.wet * (1 - climate.lying)
    const soft = Math.max(b.gravel, b.broken * 0.55)
    const drag = Math.max(b.lock, b.spin)
    if (!paused) {
      const loosened = (1 - damped) * soft * (0.75 * smoothstep(3, 12, b.v) + drag)
      splash.update(dt, t, { x: b.x - ox, y: b.y, z: b.z - oz }, nose, b.v, Math.max(world.wading(b.s), damped * 0.4 * smoothstep(4, 16, b.v)), loosened, (1 - damped) * (1 - soft) * drag * 0.7)
      const reach = b.spec.wheelbase / 2
      marks.update(t, { x: b.x - Math.sin(nose) * reach, y: b.y - Math.tan(b.roadPitch) * reach, z: b.z - Math.cos(nose) * reach }, ox, oz, drag * (1 - soft) * (1 - 0.8 * damped) * (1 - climate.lying))
      // Something big going by leaves a wave of air behind it. With the bike riding itself, the controller is half asleep.
      const { near, big } = life.sound
      loop.input.feel(feel.update(dt, b, near * near * (0.3 + 0.7 * big), ui.title || ui.rest ? 0 : ui.auto ? 0.5 : 1, world))
    }
    if (t > loop.askAt) {
      loop.askAt = t + 0.7
      const near = world.journey.wanted(b.z, SIGHT)
      for (const r of near) if (!regionReady(r)) fetchRegion(r)
      rest(near)
    }
    if (ui.loading && curtain.current > 1 && tiles.pendingNear === 0 && road.loaded >= 3) {
      ui.set({ loading: false })
      scatter.rehearsing = life.rehearsing = false
      performance.mark('ride-ready')
      // Phones ride on the softer ones.
      if (quality !== 'low') setTimeout(() => void sharpen(gl), 3000)
    }

    // ---- indicators: the lamp and its relay
    const flash = loop.signal && ((t - loop.signalAt) * 1.45) % 1 < 0.5 ? loop.signal : 0
    if (loop.signal && flash !== loop.flash && !paused) audio.tick(flash !== 0)
    loop.flash = flash

    // ---- bike and camera
    // Behind the title the bike itself is the thing to see; the ride begins in its saddle.
    const view = ui.title && ui.camera === 'handlebar' ? 'chase' : ui.camera
    speed.saddle = view === 'handlebar' && !ui.photo && !ui.rest
    const shown = ui.photo || ui.rest || view === 'cinematic' ? 0 : ui.rush
    speed.rush = rig.rush = rushOf(b.v) * shown
    speed.smear = paused ? 0 : smearOf(b.v) * shown
    model.root.position.set(b.x - ox, b.y, b.z - oz)
    model.apply(b, t, loop.lamp, climate.night, Math.max(climate.mist, climate.rain * 0.7, climate.snow * 0.8), loop.flash)
    lookBehind(dt, b, world, life.traffic.cars, climate.night)
    model.rider.show(view !== 'handlebar' || ui.photo || ui.rest ? 'all' : 'eyes')
    if (ui.photo) {
      const { studio } = loop.input
      if (studio.zoom) photo.zoom(Math.exp(-studio.zoom * dt * 1.1))
      photo.update(dt, cam, world, studio, b, ox, oz)
      rig.x = photo.x
      rig.y = photo.y
      rig.z = photo.z
      rig.yaw = photo.yaw
      const v = loop.view
      v.yaw = photo.yaw
      v.pitch = photo.pitch
      v.fov = cam.fov
      v.aspect = cam.aspect
      v.train = train.inView(photo.x, photo.z, photo.yaw, (Math.atan(Math.tan((cam.fov * Math.PI) / 360) * cam.aspect)))
    } else {
      const { look } = loop.input
      eyes.update(dt, look.x, look.y, look.behind && !paused)
      rig.tipped = model.rider.down * REST
      rig.update(dt, cam, b, world, view, ox, oz, t, ui.rest ? loop.place : null, eyes)
    }
    life.draw(b, ox, oz, climate.night, climate.dim, rig.x, rig.z)
    const broad = shade.update(loop.focus.set(b.x - ox, b.y, b.z - oz), cam.position, loop.upv.set(Math.sin(rig.yaw), 0, Math.cos(rig.yaw)), daylight.dir)
    tiles.cull(cam, (broad ? shade.far : sun).shadow.getFrustum(), ox, oz)
    scatter.update(rig.x, rig.z, rig.yaw, ox, oz, Math.min(1.5, Math.max(1, 0.577 / Math.tan((cam.fov * Math.PI) / 360))))
    verge.update(b.s, rig.x, rig.z, rig.yaw, ox, oz)
    tea.update(rig.x, rig.z, rig.yaw, ox, oz)
    const vx = Math.sin(b.yaw) * b.v
    const vz = Math.cos(b.yaw) * b.v
    cam.getWorldDirection(loop.look)
    adapt(dt, world, rig, loop.look, !daylight.faint, 1 - climate.cover * 0.8)
    drip(paused ? 0 : dt, climate.rain, b.v, speed.saddle)
    // Without the picture effects the renderer does the tone mapping itself.
    gl.toneMappingExposure = exposure.value
    model.headlight.getWorldPosition(loop.lampAt)
    loop.lampDir.set(Math.sin(b.yaw), -0.06, Math.cos(b.yaw)).normalize()
    falling.update(dt, climate, rig, loop.look, vx, vz, loop.lampAt, loop.lampDir, loop.lamp * climate.night, STILL || paused ? 0 : speed.rush)
    lamps.update(dt, b.x, b.z, { x: b.x + Math.sin(b.yaw) * 16, z: b.z + Math.cos(b.yaw) * 16 }, ox, oz, climate.night, gl.domElement.height)

    // ---- sun follows, snapped to shadow texels so edges do not crawl
    const reach = sun.shadow.camera.right
    const texel = (reach * 2) / Math.max(512, sun.shadow.mapSize.x)
    const L = daylight.dir
    const f = reach * 0.62
    // Around what the camera sees, which in the cinematic view is not where the bike is.
    loop.focus.set(rig.x - ox + Math.sin(rig.yaw) * f, b.y, rig.z - oz + Math.cos(rig.yaw) * f)
    loop.right.set(L.z, 0, -L.x).normalize()
    loop.upv.crossVectors(L, loop.right)
    const a = loop.focus.dot(loop.right)
    const u = loop.focus.dot(loop.upv)
    loop.focus.addScaledVector(loop.right, Math.round(a / texel) * texel - a).addScaledVector(loop.upv, Math.round(u / texel) * texel - u)
    sun.target.position.copy(loop.focus)
    sun.position.copy(loop.focus).addScaledVector(L, 210)

    atmos.uTime.value = t
    atmos.uOrigin.value.set(((ox % 4096) + 4096) % 4096, ((oz % 4096) + 4096) % 4096)
    follow(world, b.z, ox, oz)
    atmos.uValleyY.value += (world.floor(b.z) - atmos.uValleyY.value) * (t < 1 ? 1 : damp(0.5, dt))
    audio.update(dt, b, horn, listen(world, b, climate, train.sound, life.sound, loop.rung), { volume: ui.muted || ui.loading ? 0 : ui.volume, music: ui.music, duck: paused ? 0.3 : 1, engine: 1 })

    if (curtain.current === -2) {
      // Lights, sky and fog are as they will be, so what is prepared now is what will be used.
      curtain.current = -1
      waitFor('light')
      const lift = () => {
        if (curtain.current >= 0) return
        curtain.current = 0
        waitFor('road')
        parts.root.visible = true
      }
      readyShaders().then(lift, lift)
      parts.root.visible = false
      setTimeout(lift, 20000)
    } else if (curtain.current >= 0) curtain.current++
  })
  return null
}

/** What the controller is made to feel. */
const feel = new Feel()

/** Shows the teacher what the bike is doing. */
function teach(dt: number, b: Bike) {
  const { box } = b
  if (!box || !school) return
  if (school.cold) {
    school.cold = false
    box.kill()
  }
  // Someone sitting on a hill for the first time should not have to begin by rolling off it.
  if (school.hold) b.held = true
  school.update(dt, {
    on: box.on, cranking: box.cranking > 0, gear: box.gear, lever: box.lever, grip: engagement(box.spec.clutch, box.lever), throttle: b.throttle, front: b.braking, rear: b.rear,
    s: b.s, v: b.v, rpm: box.rpm, redline: box.spec.redline, lug: box.lug, hop: b.hop, stalls: box.stalls, kicks: box.kicks, said: box.said, way: box.way,
  })
}

const today = () => new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
/** One notice for whatever has just been managed. */
export const cheer = (done: Wish[], also = '') => {
  const text = [also, ...done.map((w) => `${w.text}: done.`)].filter(Boolean).join(' ')
  if (text) useUi.getState().set({ notice: text })
}

/** The bike has come to rest at a stall, a shrine or a view. */
function arrive(stop: Stop, z: number) {
  const region = ride.world.journey.main(z).id
  loop.stop = null
  loop.place = stop.site
  if (stop.mark === 'shrine') loop.rung++
  const wishes: Wish[] = []
  if (stop.mark === 'chai') {
    ride.fuel = 1
    wishes.push(...note((b) => ({ chai: b.chai + 1, rain: ride.climate.rain > 0.45 ? 1 : b.rain })))
  }
  const fresh = stamp(region, stop.mark, today(), wishes)
  useUi.getState().set({ rest: { mark: stop.mark, region, fresh }, title: false })
  cheer(wishes)
  saveRide()
}

const seen = { greeted: 0, herds: 0, wading: false, dark: 0, low: false }
/** Notes in the passport what happens along the way. Runs every frame, so it only writes when something has. */
function keepBook(b: Bike, km: number, world: World, life: Life, night: number, guided: boolean) {
  // Left to ride itself for hours, the bike keeps enough for the next rider.
  if (!guided || ride.fuel > 0.2) ride.fuel = burn(ride.fuel, km)
  if (ride.fuel < 0.15 && !seen.low) cheer([], 'The tank is running low. Any chai stall will fill it.')
  seen.low = ride.fuel < 0.15
  if (life.greeted !== seen.greeted) {
    const more = life.greeted - seen.greeted
    seen.greeted = life.greeted
    cheer(note((k) => ({ greeted: k.greeted + more })))
  }
  if (life.herd.waited !== seen.herds) {
    seen.herds = life.herd.waited
    cheer(note((k) => ({ herds: k.herds + 1 })))
  }
  const wading = world.wading(b.s) > 0.5
  if (wading && !seen.wading) cheer(note((k) => ({ fords: k.fords + 1 })))
  seen.wading = wading
  if (night > 0.6) seen.dark += km
  if (seen.dark > 0.25) {
    const more = seen.dark
    seen.dark = 0
    cheer(note((k) => ({ night: k.night + more })))
  }
  if (world.drifts(b.z) > 0.6 && usePassport.getState().book.walls === 0) cheer(note(() => ({ walls: 1 })))
}

/** If a model fails to arrive, say so instead of leaving the loading screen up for good. */
class ModelGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(e: unknown) {
    console.error(e)
    useUi.getState().set({ failed: true })
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

/** A phone short of memory, or a driver that restarts, takes the graphics away. The ride is saved and picked up again. */
function Watch() {
  const el = useThree((s) => s.gl.domElement)
  useEffect(() => {
    const lost = (e: Event) => {
      // The canvas also gives up its graphics when it is being thrown away.
      if (!el.isConnected) return
      e.preventDefault()
      saveRide()
      const now = Date.now()
      const last = +(sessionStorage.getItem('pahadi-lost') ?? 0)
      sessionStorage.setItem('pahadi-lost', String(now))
      if (now - last < 60000) return useUi.getState().set({ title: true, notice: 'The graphics keep stopping. Your ride is saved: close some other tabs, then refresh the page.' })
      useUi.getState().set({ notice: 'The graphics stopped for a moment. Picking the ride up again…' })
      setTimeout(() => location.reload(), 1800)
    }
    el.addEventListener('webglcontextlost', lost)
    return () => el.removeEventListener('webglcontextlost', lost)
  }, [el])
  return null
}

/** Counts whole frames, including shadow and post passes. */
function Meter() {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    gl.info.autoReset = false
    return () => void (gl.info.autoReset = true)
  }, [gl])
  useFrame(() => {
    perf.calls = gl.info.render.calls
    perf.triangles = gl.info.render.triangles
    gl.info.reset()
  })
  return null
}

/** Runs after everything else has been drawn, while the picture is still there to be copied. */
function Shutter({ quality }: { quality: Quality }) {
  const { gl, scene, camera } = useThree()
  useFrame(() => {
    // Without the effects nobody else draws the scene once a hook like this one exists.
    if (quality === 'low') gl.render(scene, camera)
    const { shoot } = loop
    if (!shoot) return
    loop.shoot = null
    const copy = document.createElement('canvas')
    copy.width = gl.domElement.width
    copy.height = gl.domElement.height
    copy.getContext('2d')!.drawImage(gl.domElement, 0, 0)
    shoot(copy)
  }, 2)
  return null
}

/** Keeps the number of pixels within what the tier can afford, whatever the window's size. */
function Sharpness({ quality }: { quality: Quality }) {
  const width = useThree((s) => s.size.width)
  const height = useThree((s) => s.size.height)
  const setDpr = useThree((s) => s.setDpr)
  // A saved picture is always as sharp as the tier allows.
  const scale = useUi((s) => (s.photo ? 1 : s.scale))
  useEffect(() => {
    const t = TIERS[quality]
    setDpr(Math.min(window.devicePixelRatio, t.dpr, Math.sqrt((t.pixels * 1e6) / Math.max(1, width * height))) * scale)
  }, [quality, width, height, setDpr, scale])
  return null
}

export function Scene() {
  const quality = useUi((s) => s.quality)
  return (
    <Canvas
      shadows="percentage"
      dpr={1}
      // Opaque, because leaf edges leave partial alpha behind and the page would show through.
      gl={{ alpha: false, antialias: quality === 'low', powerPreference: 'high-performance', toneMapping: THREE.AgXToneMapping }}
      camera={{ near: 0.15, far: 9000, fov: 60 }}
    >
      <Meter />
      <Sharpness quality={quality} />
      <ModelGuard>
        <Suspense fallback={null}>
          <Ride />
        </Suspense>
      </ModelGuard>
      <Watch />
      {quality !== 'low' && <Effects tier={quality} />}
      <Shutter quality={quality} />
    </Canvas>
  )
}

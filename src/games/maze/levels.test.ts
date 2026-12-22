import { describe, it, expect, vi } from 'vitest'
import { MazeGame } from './MazeGame'
import { MAZE_LEVELS } from './levels'
import type { GameConfig } from '../engine/types'
import type { CellType, MazeLevel } from './types'

function gauntlet(): MazeLevel {
  const level = MAZE_LEVELS.find((l) => l.id === 'maze-4')
  if (!level) throw new Error('maze-4 not found')
  return level
}

function makeGame(): { game: MazeGame; container: HTMLElement; won: () => boolean } {
  const container = document.createElement('div')
  const canvas = document.createElement('canvas')
  container.appendChild(canvas)
  const ctx = {
    fillRect: vi.fn(),
    clearRect: vi.fn(),
    fillText: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    font: '',
    textAlign: '',
    textBaseline: '',
    fillStyle: '',
    globalAlpha: 1,
  } as unknown as CanvasRenderingContext2D
  vi.spyOn(canvas, 'getContext').mockReturnValue(ctx)

  let finalScore: number | null = null
  const config: GameConfig = {
    canvas,
    colors: { bg: '#1e1e1e', fg: '#d4d4d4', accent: '#d4a053', warn: '#c9784a', line: '#3c3c3c' },
    onStateChange: () => {},
    onGameOver: (score: number) => {
      finalScore = score
    },
  }
  const game = new MazeGame(config)
  game.loadLevel(gauntlet())
  game.start()
  return { game, container, won: () => finalScore !== null }
}

function press(container: HTMLElement, keys: string): void {
  for (const ch of keys) {
    const code = /\d/.test(ch) ? `Digit${ch}` : `Key${ch.toUpperCase()}`
    container.dispatchEvent(new KeyboardEvent('keydown', { code, key: ch }))
  }
}

/** Cells reachable from start with hjkl only, treating closed doors as walls. */
function walkable(grid: CellType[][]): Set<string> {
  const start = grid.flatMap((row, r) => row.map((cell, c) => ({ cell, r, c }))).find((x) => x.cell === 'start')
  const seen = new Set<string>()
  if (!start) return seen
  const queue: Array<[number, number]> = [[start.r, start.c]]
  seen.add(`${start.r},${start.c}`)
  while (queue.length > 0) {
    const next = queue.shift()
    if (!next) break
    const [r, c] = next
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nr = r + dr
      const nc = c + dc
      const cell = grid[nr]?.[nc]
      if (cell === undefined || cell === 'wall' || cell === 'door') continue
      const key = `${nr},${nc}`
      if (seen.has(key)) continue
      seen.add(key)
      queue.push([nr, nc])
    }
  }
  return seen
}

describe('The Gauntlet (maze-4)', () => {
  it('is solved by opening every door with its motion', () => {
    const { game, container, won } = makeGame()
    press(container, '3w')
    expect(game.getMazeState()).toMatchObject({ playerRow: 1, playerCol: 5 })
    press(container, 'fa')
    expect(game.getMazeState()).toMatchObject({ playerRow: 5, playerCol: 10 })
    press(container, 'j')
    press(container, '2e')
    expect(game.getMazeState()).toMatchObject({ playerRow: 7, playerCol: 2 })
    press(container, '2e')
    expect(won()).toBe(true)
    game.stop()
  })

  it('keeps a door closed when the motion does not match', () => {
    const { game, container } = makeGame()
    press(container, 'ww')
    expect(game.getMazeState()).toMatchObject({ playerRow: 0, playerCol: 7 })
    press(container, 'w') // lands on the 3w door with plain w
    expect(game.getMazeState()).toMatchObject({ playerRow: 0, playerCol: 7 })
    expect(game.getMazeState().lastMotion?.result).toBe('blocked')
    game.stop()
  })

  it('does not let f jump over a closed door', () => {
    const { game, container } = makeGame()
    press(container, 'fa')
    expect(game.getMazeState()).toMatchObject({ playerRow: 0, playerCol: 0 })
    expect(game.getMazeState().lastMotion?.result).toBe('blocked')
    game.stop()
  })

  it('needs every door: the goal is unreachable while any door stays closed', () => {
    const level = gauntlet()
    const goal = level.grid.flatMap((row, r) => row.map((cell, c) => ({ cell, r, c }))).find((x) => x.cell === 'goal')
    expect(goal).toBeDefined()
    for (const skip of level.doors) {
      // Open every door except one; the goal must still be out of reach.
      const grid = level.grid.map((row, r) =>
        row.map((cell, c): CellType => {
          if (cell !== 'door') return cell
          return r === skip.row && c === skip.col ? 'door' : 'open'
        }),
      )
      expect(walkable(grid).has(`${goal?.r},${goal?.c}`)).toBe(false)
    }
  })

  it('places every door on a door cell', () => {
    const level = gauntlet()
    for (const door of level.doors) {
      expect(level.grid[door.row][door.col]).toBe('door')
    }
  })
})
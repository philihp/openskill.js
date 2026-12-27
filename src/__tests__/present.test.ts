import { describe, it, expect } from '#test-helpers'
import { map, sum, zipWith } from 'ramda'
import { rate, rating, predictWin, predictDraw, predictRank } from '..'
import type { Gamma, Model, Rating } from '..'
import * as models from '../models'

const precision = 9

const teams = [
  [rating({ mu: 27, sigma: 6 }), rating({ mu: 21, sigma: 8 })],
  [rating({ mu: 25, sigma: 7 }), rating({ mu: 29, sigma: 3 }), rating({ mu: 20, sigma: 5 })],
  [rating({ mu: 24, sigma: 4 })],
]
const present = [[1, 0.5], [0.3, 0.9, 0.7], [0.6]]
const rank = [2, 1, 3]

const expectClose = (actual: Rating[][], expected: Rating[][]) =>
  actual.flat().forEach(({ mu, sigma }, i) => {
    expect(mu).toBeCloseTo(expected.flat()[i].mu, precision)
    expect(sigma).toBeCloseTo(expected.flat()[i].sigma, precision)
  })

describe('present', () => {
  Object.entries(models).forEach(([name, model]) => {
    describe(name, () => {
      it('changes nothing when every player is there for the full match', () => {
        expect(
          rate(teams, {
            model,
            rank,
            present: map(
              map(() => 1),
              teams
            ),
          })
        ).toStrictEqual(rate(teams, { model, rank }))
      })

      // Hua & Weng (2026), eq. 14a: the change in mu is (α σ² / σ_team²) Ω, and
      // eq. 16: the part of σ² that goes away is (α σ / σ_team)² Δ. Ω, Δ and
      // σ_team are the same for all players on a team.
      it('gives each player the share of the update in Hua & Weng (2026)', () => {
        rate(teams, { model, rank, present, tau: 0 }).forEach((team, i) => {
          const omegas = team.map(({ mu }, j) => (mu - teams[i][j].mu) / (present[i][j] * teams[i][j].sigma ** 2))
          const deltas = team.map(
            ({ sigma }, j) => (1 - (sigma / teams[i][j].sigma) ** 2) / (present[i][j] * teams[i][j].sigma) ** 2
          )
          omegas.forEach((omega) => expect(omega).toBeCloseTo(omegas[0], precision))
          deltas.forEach((delta) => expect(delta).toBeCloseTo(deltas[0], precision))
        })
      })

      it('gives the same result as a match without the absent player', () => {
        const [a, b, c, d] = [rating({ mu: 30 }), rating({ mu: 20 }), rating({ mu: 28 }), rating({ mu: 22 })]
        const [[a1, b1], [c1, d1]] = rate(
          [
            [a, b],
            [c, d],
          ],
          {
            model,
            present: [
              [1, 0],
              [1, 1],
            ],
          }
        )
        const [[a2], [c2, d2]] = rate([[a], [c, d]], { model })
        expectClose([[a1, c1, d1]], [[a2, c2, d2]])
        // tau does not apply to a player who was not in the match
        expect(b1).toStrictEqual(b)
      })
    })
  })

  // The complete two-team update, from the equations of the paper: 13-16, with
  // Ω and Δ of Weng & Lin (2011) for a Bradley-Terry model.
  it('agrees with the equations of the paper for a match of two teams', () => {
    const [won, lost] = teams
    const [alphaWon, alphaLost] = present
    const beta = 25 / 6
    const muOf = (team: Rating[], alpha: number[]) => sum(zipWith((p, a) => a * p.mu, team, alpha))
    const varianceOf = (team: Rating[], alpha: number[]) => sum(zipWith((p, a) => a ** 2 * p.sigma ** 2, team, alpha))
    const [varWon, varLost] = [varianceOf(won, alphaWon), varianceOf(lost, alphaLost)]
    const c = Math.sqrt(varWon + varLost + 2 * beta ** 2)
    const p = 1 / (1 + Math.exp((muOf(lost, alphaLost) - muOf(won, alphaWon)) / c))
    const update = (variance: number, outcome: number) => (player: Rating, a: number) => {
      const omega = (variance / c) * outcome
      const delta = (Math.sqrt(variance) / c) * (variance / c ** 2) * p * (1 - p)
      return {
        mu: player.mu + ((a * player.sigma ** 2) / variance) * omega,
        sigma: player.sigma * Math.sqrt(1 - (a ** 2 * player.sigma ** 2 * delta) / variance),
      }
    }
    expectClose(rate([won, lost], { present: [alphaWon, alphaLost], tau: 0, model: models.bradleyTerryFull }), [
      zipWith(update(varWon, 1 - p), won, alphaWon),
      zipWith(update(varLost, p - 1), lost, alphaLost),
    ])
  })

  it('keeps present with its team when rank changes the order', () => {
    const [first, second, third] = rate(teams, { rank, present })
    const [b, a, c] = rate([teams[1], teams[0], teams[2]], { present: [present[1], present[0], present[2]] })
    expectClose([first, second, third], [a, b, c])
  })

  it('works together with weight, tau, limitSigma, score and margin', () => {
    const options = { score: [10, 30, 5], margin: 2, limitSigma: true, tau: 0.3 }
    const full = map(
      map(() => 1),
      teams
    )
    expect(rate(teams, { ...options, weight: present, present: full })).toStrictEqual(
      rate(teams, { ...options, weight: present })
    )
    rate(teams, { ...options, tau: 3, present }).forEach((team, i) =>
      team.forEach(({ sigma }, j) => expect(sigma).toBeLessThanOrEqual(teams[i][j].sigma))
    )
  })

  it('does not change the teams that it gets', () => {
    const before = structuredClone(teams)
    rate(teams, { present })
    predictWin(teams, { present })
    expect(teams).toStrictEqual(before)
  })

  it('gives scaled players, and no present option, to a custom model', () => {
    const seen: unknown[] = []
    const model: Model = (game, options) => {
      seen.push(game[0][1].mu, options?.present)
      return game.map((team) => team.map((player) => ({ ...player })))
    }
    const [[, player]] = rate([[rating(), rating()], [rating()]], { model, tau: 0, present: [[1, 0.5], [1]] })
    expect(seen).toStrictEqual([12.5, undefined])
    expect(player).toStrictEqual(rating())
  })

  it('gives all options but present to a custom model', () => {
    const seen: unknown[] = []
    const model: Model = (game, options = {}) => {
      seen.push(options.model, options.present, options.beta, options.kappa)
      return game.map((team) => [...team])
    }
    rate([[rating()], [rating()]], { model, present: [[1], [1]], beta: 3, kappa: 0.001 })
    expect(seen).toStrictEqual([model, undefined, 3, 0.001])
  })

  it('works with margin: a bigger win moves the players who were there, and not a player with 0', () => {
    const pair = [[rating(), rating(), rating()], [rating()]]
    const options = { score: [37, 12], present: [[1, 0.5, 0], [1]], tau: 0 }
    const [[a1, b1, c1]] = rate(pair, options)
    const [[a2, b2, c2]] = rate(pair, { ...options, margin: 10 })
    const factor = 1 + Math.log1p(25 - 10)
    expect(a2.mu - 25).toBeCloseTo(factor * (a1.mu - 25))
    expect(b2.mu - 25).toBeCloseTo(factor * (b1.mu - 25))
    expect([c1, c2]).toStrictEqual([rating(), rating()])
  })

  it('gives a finite result with a custom gamma', () => {
    const gamma: Gamma = (_c, k) => 1 / k
    rate(teams, { present, gamma })
      .flat()
      .forEach(({ mu, sigma }) => expect(Number.isFinite(mu) && Number.isFinite(sigma)).toBe(true))
  })

  describe('predictions with pairwiseBeta', () => {
    const game = [[rating({ mu: 30 }), rating()], [rating()], [rating({ mu: 20 })]]
    const without = [[rating({ mu: 30 })], [rating()], [rating({ mu: 20 })]]
    const options = { pairwiseBeta: true }
    const absent = [[1, 0], [1], [1]]

    it('leaves out a player with 0', () => {
      expect(predictWin(game, { ...options, present: absent })).toStrictEqual(predictWin(without, options))
      expect(predictDraw(game, { ...options, present: absent })).toStrictEqual(predictDraw(without, options))
      expect(predictRank(game, { ...options, present: absent })).toStrictEqual(predictRank(without, options))
    })
  })

  describe('predictions', () => {
    const pair = [
      [rating(), rating()],
      [rating(), rating()],
    ]
    const half = [
      [1, 0.5],
      [1, 1],
    ]

    it('changes nothing when every player is there for the full match', () => {
      const options = {
        present: map(
          map(() => 1),
          teams
        ),
      }
      expect(predictWin(teams, options)).toStrictEqual(predictWin(teams))
      expect(predictDraw(teams, options)).toBe(predictDraw(teams))
      expect(predictRank(teams, options)).toStrictEqual(predictRank(teams))
    })

    it('gives a smaller chance to a team that misses a player for half of the match', () => {
      const [first, second] = predictWin(pair, { present: half })
      expect(first).toBeLessThan(0.5)
      expect(first + second).toBeCloseTo(1, precision)
      expect(map(([place]) => place, predictRank(pair, { present: half }))).toStrictEqual([2, 1])
      expect(predictDraw(pair, { present: half })).toBeLessThan(predictDraw(pair))
    })

    it('ignores a player who is not there', () => {
      const options = {
        present: [
          [1, 0],
          [1, 1],
        ],
      }
      const without = [[pair[0][0]], pair[1]]
      expect(predictWin(pair, options)).toStrictEqual(predictWin(without))
      expect(predictDraw(pair, options)).toBe(predictDraw(without))
    })
  })

  it('gives a custom model only the options that 5.1.0 gave it', () => {
    const keysSeen = (options: Parameters<typeof rate>[1]) => {
      const seen: string[][] = []
      const model: Model = (given, modelOptions = {}) => {
        seen.push(Object.keys(modelOptions).sort())
        return given
      }
      rate(teams, { ...options, model })
      return seen
    }
    expect(keysSeen({})).toStrictEqual([['model', 'rank', 'weight']])
    expect(keysSeen({ present })).toStrictEqual([['model', 'rank', 'weight']])
    expect(keysSeen({ score: [1, 2, 3] })).toStrictEqual([['model', 'rank', 'score', 'weight']])
  })

  describe('errors', () => {
    const game = [[rating(), rating()], [rating()]]
    const attempts = (options: Parameters<typeof rate>[1]) => [
      () => rate(game, options),
      () => predictWin(game, options),
      () => predictDraw(game, options),
      () => predictRank(game, options),
    ]

    it('throws when a value is not from 0 to 1', () => {
      ;[30, 1.01, -0.1, NaN, Infinity].forEach((value) =>
        attempts({ present: [[1, value], [1]] }).forEach((attempt) => expect(attempt).toThrow(RangeError))
      )
    })

    it('throws when a value is not a number', () => {
      const notNumbers = [[true, '1'], [1]] as unknown as number[][]
      attempts({ present: notNumbers }).forEach((attempt) => expect(attempt).toThrow('from 0 to 1'))
    })

    it('throws when the shape is not the shape of the teams', () => {
      ;[
        [[1, 1]],
        [[1], [1]],
        [
          [1, 1],
          [1, 1],
        ],
        [],
      ].forEach((wrong) => attempts({ present: wrong }).forEach((attempt) => expect(attempt).toThrow('same shape')))
    })

    it('throws when a team has no player who was there', () => {
      attempts({ present: [[0, 0], [1]] }).forEach((attempt) => expect(attempt).toThrow('at least one player'))
    })

    it('throws together with balance', () => {
      attempts({ present: [[1, 1], [1]], balance: true }).forEach((attempt) => expect(attempt).toThrow('balance'))
    })
  })
})

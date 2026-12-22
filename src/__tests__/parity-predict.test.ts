import { describe, it, expect } from '#test-helpers'
import { predictDraw, predictRank, predictWin, rating } from '..'
import { Options, Team } from '../types'

// Parity with the prediction methods of openskill.py 6.2.0, which you get with
// `pairwiseBeta: true`. The expected values come from PlackettLuce in
// openskill.py 6.2.0. All five Python models give the same predictions.
//
// The values agree to 14 decimal places, not to the last bit: Python's `erf`
// and `inv_cdf` and the stdlib functions here differ in the last bit for some
// inputs.

type Scenario = {
  name: string
  options: Options
  teams: Team[]
  win: number[]
  draw: number
  rank: [number, number][]
}

const precision = 14

const scenarios: Scenario[] = [
  // https://github.com/vivekjoshy/openskill.py/blob/v6.2.0/tests/models/weng_lin/test_plackett_luce.py#L487-L509
  {
    name: 'five teams of test_predict_win',
    options: {},
    teams: [
      [
        { mu: 25.0, sigma: 8.333333333333334 },
        { mu: 32.444, sigma: 5.123 },
      ],
      [
        { mu: 73.381, sigma: 1.421 },
        { mu: 25.188, sigma: 6.211 },
      ],
      [{ mu: 32.444, sigma: 5.123 }],
      [{ mu: 25.0, sigma: 8.333333333333334 }],
      [{ mu: 73.381, sigma: 1.421 }],
    ],
    win: [0.2050117222441677, 0.39970786133150343, 0.0765642110657216, 0.02681178253607659, 0.29190442282253065],
    draw: 0.019440388678841247,
    rank: [
      [3, 0.2050117222441677],
      [1, 0.39970786133150343],
      [4, 0.0765642110657216],
      [5, 0.02681178253607659],
      [2, 0.29190442282253065],
    ],
  },
  // https://github.com/vivekjoshy/openskill.py/blob/v6.2.0/tests/models/weng_lin/test_plackett_luce.py#L487-L509
  {
    name: 'two teams of test_predict_win',
    options: {},
    teams: [
      [
        { mu: 25.0, sigma: 8.333333333333334 },
        { mu: 32.444, sigma: 5.123 },
      ],
      [
        { mu: 73.381, sigma: 1.421 },
        { mu: 25.188, sigma: 6.211 },
      ],
    ],
    win: [0.0008308945244597798, 0.9991691054755403],
    draw: 0.0012244909390520808,
    rank: [
      [2, 0.0008308945244597798],
      [1, 0.9991691054755403],
    ],
  },
  // https://github.com/vivekjoshy/openskill.py/blob/v6.2.0/tests/models/weng_lin/test_plackett_luce.py#L512-L521
  {
    name: 'five players of test_predict_5p_impostor',
    options: {},
    teams: [
      [{ mu: 25.0, sigma: 8.333333333333334 }],
      [{ mu: 25.0, sigma: 8.333333333333334 }],
      [{ mu: 25.0, sigma: 8.333333333333334 }],
      [{ mu: 32.444, sigma: 5.123 }],
      [{ mu: 25.0, sigma: 8.333333333333334 }],
    ],
    win: [0.17572488468641098, 0.17572488468641098, 0.17572488468641098, 0.2971004612543561, 0.17572488468641098],
    draw: 0.1384283368818968,
    rank: [
      [2, 0.17572488468641098],
      [2, 0.17572488468641098],
      [2, 0.17572488468641098],
      [1, 0.2971004612543561],
      [2, 0.17572488468641098],
    ],
  },
  // https://github.com/vivekjoshy/openskill.py/blob/v6.2.0/tests/models/weng_lin/test_plackett_luce.py#L524-L549
  {
    name: 'two teams of test_predict_draw',
    options: {},
    teams: [
      [
        { mu: 25.0, sigma: 8.333333333333334 },
        { mu: 32.444, sigma: 1.123 },
      ],
      [
        { mu: 35.881, sigma: 0.0001 },
        { mu: 25.188, sigma: 1e-5 },
      ],
    ],
    win: [0.3620272357945509, 0.6379727642054491],
    draw: 0.1919967298043005,
    rank: [
      [2, 0.3620272357945509],
      [1, 0.6379727642054491],
    ],
  },
  // https://github.com/vivekjoshy/openskill.py/blob/v6.2.0/tests/models/weng_lin/test_plackett_luce.py#L524-L549
  {
    name: 'five teams of test_predict_draw',
    options: {},
    teams: [
      [
        { mu: 25.0, sigma: 8.333333333333334 },
        { mu: 32.444, sigma: 1.123 },
      ],
      [
        { mu: 35.881, sigma: 0.0001 },
        { mu: 25.188, sigma: 1e-5 },
      ],
      [{ mu: 25.0, sigma: 8.333333333333334 }],
      [{ mu: 32.444, sigma: 1.123 }],
      [{ mu: 35.881, sigma: 0.0001 }],
    ],
    win: [0.33293378842396354, 0.3637757634959568, 0.03846960145446538, 0.10568566260879719, 0.1591351840168171],
    draw: 0.06037355052649751,
    rank: [
      [2, 0.33293378842396354],
      [1, 0.3637757634959568],
      [5, 0.03846960145446538],
      [4, 0.10568566260879719],
      [3, 0.1591351840168171],
    ],
  },
  // https://github.com/vivekjoshy/openskill.py/blob/v6.2.0/tests/models/weng_lin/test_plackett_luce.py#L524-L549
  {
    name: 'one player against the same player, of test_predict_draw',
    options: {},
    teams: [[{ mu: 35.881, sigma: 0.0001 }], [{ mu: 35.881, sigma: 0.0001 }]],
    win: [0.5, 0.5],
    draw: 0.4999999998765418,
    rank: [
      [1, 0.5],
      [1, 0.5],
    ],
  },
  // https://github.com/vivekjoshy/openskill.py/blob/v6.2.0/tests/models/weng_lin/test_plackett_luce.py#L552-L582
  {
    name: 'three teams of test_predict_rank',
    options: {},
    teams: [
      [
        { mu: 34, sigma: 0.25 },
        { mu: 24, sigma: 0.5 },
      ],
      [
        { mu: 32, sigma: 0.25 },
        { mu: 22, sigma: 0.5 },
      ],
      [
        { mu: 30, sigma: 0.25 },
        { mu: 20, sigma: 0.5 },
      ],
    ],
    win: [0.553414448373897, 0.3333333333333333, 0.11325221829276967],
    draw: 0.19093267376454945,
    rank: [
      [1, 0.553414448373897],
      [2, 0.3333333333333333],
      [3, 0.11325221829276967],
    ],
  },
  // https://github.com/vivekjoshy/openskill.py/blob/v6.2.0/tests/models/weng_lin/test_plackett_luce.py#L552-L582
  {
    name: 'three identical teams of test_predict_rank',
    options: {},
    teams: [
      [
        { mu: 34, sigma: 0.25 },
        { mu: 24, sigma: 0.5 },
      ],
      [
        { mu: 34, sigma: 0.25 },
        { mu: 24, sigma: 0.5 },
      ],
      [
        { mu: 34, sigma: 0.25 },
        { mu: 24, sigma: 0.5 },
      ],
    ],
    win: [0.3333333333333333, 0.3333333333333333, 0.3333333333333333],
    draw: 0.2820770017187534,
    rank: [
      [1, 0.3333333333333333],
      [1, 0.3333333333333333],
      [1, 0.3333333333333333],
    ],
  },
  {
    name: 'three players with mu 30, 25 and 20',
    options: {},
    teams: [[{ mu: 30, sigma: 3 }], [{ mu: 25, sigma: 3 }], [{ mu: 20, sigma: 3 }]],
    win: [0.5567477813477647, 0.3333333333333333, 0.10991888531890198],
    draw: 0.22204479395867516,
    rank: [
      [1, 0.5567477813477647],
      [2, 0.3333333333333333],
      [3, 0.10991888531890198],
    ],
  },
  {
    name: 'four players with beta 3',
    options: { beta: 3.0 },
    teams: [[{ mu: 30, sigma: 3 }], [{ mu: 25, sigma: 3 }], [{ mu: 20, sigma: 3 }], [{ mu: 28, sigma: 6 }]],
    win: [0.39155859688811456, 0.2254547488426061, 0.06781145100470863, 0.31517520326457066],
    draw: 0.1500553969035928,
    rank: [
      [1, 0.39155859688811456],
      [3, 0.2254547488426061],
      [4, 0.06781145100470863],
      [2, 0.31517520326457066],
    ],
  },
  {
    name: 'teams of different sizes with balance',
    options: { balance: true },
    teams: [
      [
        { mu: 30, sigma: 3 },
        { mu: 18, sigma: 5 },
      ],
      [
        { mu: 25, sigma: 3 },
        { mu: 24, sigma: 2 },
      ],
      [{ mu: 20, sigma: 3 }],
    ],
    win: [0.6110668717563607, 0.3888891875194535, 4.3940724185842495e-5],
    draw: 0.03271733455747239,
    rank: [
      [1, 0.6110668717563607],
      [2, 0.3888891875194535],
      [3, 4.3940724185842495e-5],
    ],
  },
]

describe('prediction parity with openskill.py 6.2.0 (pairwiseBeta)', () => {
  scenarios.forEach(({ name, options, teams, win, draw, rank }) => {
    const pairwise = { ...options, pairwiseBeta: true }

    it(`predictWin: ${name}`, () => {
      const result = predictWin(teams, pairwise)
      expect(result).toHaveLength(win.length)
      result.forEach((probability, i) => expect(probability).toBeCloseTo(win[i], precision))
    })

    it(`predictDraw: ${name}`, () => {
      expect(predictDraw(teams, pairwise)).toBeCloseTo(draw, precision)
    })

    it(`predictRank: ${name}`, () => {
      const result = predictRank(teams, pairwise)
      expect(result.map(([place]) => place)).toStrictEqual(rank.map(([place]) => place))
      result.forEach(([, probability], i) => expect(probability).toBeCloseTo(rank[i][1], precision))
    })
  })
})

describe('pairwiseBeta', () => {
  const newbie = rating()
  const strong = rating({ mu: 30, sigma: 3 })
  const weak = rating({ mu: 20, sigma: 3 })
  const game = [[strong], [newbie], [weak]]

  it('is off by default, so the 5.x results do not change', () => {
    expect(predictWin(game, { pairwiseBeta: false })).toStrictEqual(predictWin(game))
    expect(predictDraw(game, { pairwiseBeta: false })).toBe(predictDraw(game))
    expect(predictRank(game, { pairwiseBeta: false })).toStrictEqual(predictRank(game))
  })

  it('changes the win probabilities for more than two teams', () => {
    const [legacyFavorite] = predictWin(game)
    const [pairwiseFavorite] = predictWin(game, { pairwiseBeta: true })
    expect(pairwiseFavorite).toBeGreaterThan(legacyFavorite)
  })

  it('changes the draw probability for more than two players', () => {
    expect(predictDraw(game, { pairwiseBeta: true })).toBeGreaterThan(predictDraw(game))
  })

  it('does not change predictWin for two teams', () => {
    const teams = [[strong, newbie], [weak]]
    expect(predictWin(teams, { pairwiseBeta: true })).toStrictEqual(predictWin(teams))
  })

  it('does not change predictDraw for two players', () => {
    const teams = [[strong], [weak]]
    expect(predictDraw(teams, { pairwiseBeta: true })).toBe(predictDraw(teams))
  })

  it('gives the same probabilities from predictWin and predictRank', () => {
    const winProbabilities = predictWin(game, { pairwiseBeta: true })
    const rankProbabilities = predictRank(game, { pairwiseBeta: true }).map(([, probability]) => probability)
    expect(rankProbabilities).toStrictEqual(winProbabilities)
  })

  it('gives probabilities that sum to 1', () => {
    const total = predictWin([...game, [newbie, weak]], { pairwiseBeta: true }).reduce((a, b) => a + b, 0)
    expect(total).toBeCloseTo(1, precision)
  })

  // Without pairwiseBeta, teams 2 and 4 get the places 3 and 4, because their
  // equal probabilities differ in the last bit.
  it('gives equal teams the same place, as openskill.py does', () => {
    const teams = [
      [newbie, newbie, newbie],
      [newbie, newbie],
      [newbie, newbie, newbie, newbie],
      [newbie, newbie],
    ]
    const places = predictRank(teams, { pairwiseBeta: true }).map(([place]) => place)
    expect(places).toStrictEqual([2, 3, 1, 3])
  })

  it('uses the beta option', () => {
    const wide = predictWin(game, { pairwiseBeta: true, beta: 10 })
    const narrow = predictWin(game, { pairwiseBeta: true, beta: 1 })
    expect(narrow[0]).toBeGreaterThan(wide[0])
  })
})

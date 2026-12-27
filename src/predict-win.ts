import { reduce, sum } from 'ramda'
import constants from './constants'
import { presentTeams } from './present'
import util, { TeamRating } from './util'
import { phiMajor } from './statistics'
import { Options, Team } from './types'

// Lazily yield every unordered pair (i, j) with i < j over [0, n).
// Used by predictWin to walk the upper triangle without materializing
// the n²/2 pair list that xprod+filter would build eagerly.
function* upperTrianglePairs(n: number): Generator<[number, number]> {
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      yield [i, j]
    }
  }
}

// The probability that team A does better than team B, as in openskill.py
// 6.0.1 and later. β adds 2·β² to the variance of each comparison of two
// teams, for any number of teams in the game.
const pairwiseWin =
  (twoBetaSq: number) =>
  ([muA, sigmaSqA]: TeamRating, [muB, sigmaSqB]: TeamRating): number =>
    phiMajor((muA - muB) / Math.sqrt(twoBetaSq + sigmaSqA + sigmaSqB))

/**
 * The win probabilities of openskill.py's `predict_rank`, with the same
 * sequence of operations. Each team gets the mean of its win probabilities
 * against all other teams. Then the values are divided by their sum. Each
 * ordered pair is calculated by itself, so teams with equal ratings get equal
 * probabilities. `predictRank` uses this for any number of teams.
 */
export const pairwiseWinProbabilities = (teamRatings: TeamRating[], twoBetaSq: number): number[] => {
  const win = pairwiseWin(twoBetaSq)
  const opponents = teamRatings.length - 1
  const wins = teamRatings.map(
    (a, i) => teamRatings.reduce((acc, b, j) => (i === j ? acc : acc + win(a, b)), 0) / opponents
  )
  const total = sum(wins)
  return wins.map((w) => w / total)
}

// openskill.py's predict_win. It has a short path for two teams.
const pairwisePredictWin = (teamRatings: TeamRating[], twoBetaSq: number): number[] => {
  if (teamRatings.length !== 2) return pairwiseWinProbabilities(teamRatings, twoBetaSq)
  const [a, b] = teamRatings
  const p = pairwiseWin(twoBetaSq)(a, b)
  return [p, 1 - p]
}

const predictWin = (teams: Team[], options: Options = {}): number[] => {
  const { teamRating } = util(options)
  const { BETASQ, TWOBETASQ, PAIRWISE_BETA } = constants(options)

  const teamRatings = teamRating(presentTeams(teams, options))
  if (PAIRWISE_BETA) return pairwisePredictWin(teamRatings, TWOBETASQ)

  // without pairwiseBeta, keep the 5.x results: one β² for each team in the
  // game, and half of the comparisons.
  const n = teams.length
  const denom = (n * (n - 1)) / 2

  // phiMajor is symmetric: phiMajor(-x) === 1 - phiMajor(x), and the
  // sqrt(n·β² + σ²_A + σ²_B) denominator is symmetric in (A, B). Walk only
  // the upper-triangle pair stream and add the complementary mass to the
  // lower index — halves both Math.sqrt and phiMajor calls.
  const wins = reduce<[number, number], number[]>(
    (acc, [i, j]) => {
      const [muA, sigmaSqA] = teamRatings[i]
      const [muB, sigmaSqB] = teamRatings[j]
      const p = phiMajor((muA - muB) / Math.sqrt(n * BETASQ + sigmaSqA + sigmaSqB))
      acc[i] += p
      acc[j] += 1 - p
      return acc
    },
    new Array(n).fill(0),
    upperTrianglePairs(n) as unknown as [number, number][]
  )

  return wins.map((w) => w / denom)
}

export default predictWin

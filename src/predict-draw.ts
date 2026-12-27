import { filter, head, map, range, reduce, xprod } from 'ramda'
import constants from './constants'
import util, { TeamRating } from './util'
import { presentTeams } from './present'
import { phiMajor, phiMajorInverse } from './statistics'
import { Options, Team } from './types'

const predictDraw = (allTeams: Team[], options: Options = {}): number => {
  const teams = presentTeams(allTeams, options)
  const { teamRating } = util(options)
  const { BETASQ, TWOBETASQ, BETA, PAIRWISE_BETA } = constants(options)

  const totalPlayerCount = reduce((acc: number, t: Team) => acc + t.length, 0, teams)
  const drawProbability = 1 / totalPlayerCount
  const drawMargin = Math.sqrt(totalPlayerCount) * BETA * phiMajorInverse((1 + drawProbability) / 2)

  // the variance that beta adds to one comparison of two teams. With
  // pairwiseBeta it is 2·β², as in openskill.py 6.0.1 and later. Without it,
  // keep the 5.x value of one β² for each player in the game. The draw margin
  // uses the player count in the two cases, as openskill.py does.
  const betaVariance = PAIRWISE_BETA ? TWOBETASQ : totalPlayerCount * BETASQ

  const teamRatings = map<Team, TeamRating>((team) => head<TeamRating>(teamRating([team]))!, teams)

  // Sum draw-probabilities over every unordered pair (i < j) — single flat
  // reduce over the upper-triangle pair list instead of the previous nested
  // reduce + intermediate `pairwiseProbs` array.
  const idx = range(0, teamRatings.length)
  const pairs = filter(([i, j]: number[]) => i < j, xprod(idx, idx))
  const { total, count } = reduce(
    (acc: { total: number; count: number }, [i, j]: number[]) => {
      const [muA, sigmaSqA] = teamRatings[i]
      const [muB, sigmaSqB] = teamRatings[j]
      const sharedDenom = Math.sqrt(betaVariance + sigmaSqA + sigmaSqB)
      acc.total += phiMajor((drawMargin - muA + muB) / sharedDenom) - phiMajor((muB - muA - drawMargin) / sharedDenom)
      acc.count += 1
      return acc
    },
    { total: 0, count: 0 },
    pairs
  )
  return total / count
}

export default predictDraw

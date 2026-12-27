import constants from './constants'
import util from './util'
import predictWin, { pairwiseWinProbabilities } from './predict-win'
import { presentTeams } from './present'
import { Options, Team } from './types'

const predictRank = (teams: Team[], options: Options = {}): [number, number][] => {
  const { TWOBETASQ, PAIRWISE_BETA } = constants(options)
  // openskill.py's predict_rank does not use the short path that predict_win
  // has for two teams, so with pairwiseBeta, calculate all teams the same way.
  const winProbs = PAIRWISE_BETA
    ? pairwiseWinProbabilities(util(options).teamRating(presentTeams(teams, options)), TWOBETASQ)
    : predictWin(teams, options)
  return winProbs.map((prob, _, all) => [1 + all.filter((q) => q > prob).length, prob])
}

export default predictRank

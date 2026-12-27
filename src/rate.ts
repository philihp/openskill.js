import { sortBy, identity, range } from 'ramda'
import { unwind } from 'sort-unwind'

import { Rating, Options, Teams, RateResult } from './types'
import constants from './constants'
import { normalize } from './util'
import { checkPresent, enterMatch, leaveMatch } from './present'
import { marginFactor } from './margin'
import { plackettLuce } from './models'

const rate = <const T extends Teams>(teams: T, options: Options = {}): RateResult<T> => {
  const { LIMIT_SIGMA, TAU, WEIGHT_BOUNDS } = constants(options)
  // rate applies present before and after the model, so the model must not see it
  const { present, ...modelOptions } = options
  const { model = plackettLuce } = modelOptions
  checkPresent(teams, options)

  // tau adds an additive dynamics factor that keeps sigma from dropping too low,
  // matching openskill.py which always applies sqrt(sigma^2 + tau^2). When TAU=0
  // this is a no-op.
  const tauSquared = TAU * TAU
  const processedTeams = teams.map((team) =>
    team.map((p) => ({
      ...p,
      sigma: Math.sqrt(p.sigma * p.sigma + tauSquared),
    }))
  )

  // if rank provided, use it, otherwise transition scores and use that
  const rank = options.rank ?? options.score?.map((points) => -points) ?? range(1, teams.length + 1)

  // weights give credit for the result: a player's rating update is scaled by
  // their contribution to the team, and the strength of the team does not change.
  // By default each team's weights are normalized into WEIGHT_BOUNDS ([1, 2]), so
  // only relative differences within a team matter — matching openskill.py. Pass
  // weightBounds: null to apply the raw weights as-is.
  const normalizedWeight =
    options.weight && WEIGHT_BOUNDS
      ? options.weight.map((teamWeight) => normalize(teamWeight, WEIGHT_BOUNDS[0], WEIGHT_BOUNDS[1]))
      : options.weight

  // present scales each player by the part of the match that they played, so a
  // team is as strong as the players who were there
  const [orderedTeams, tenet] = unwind(rank, enterMatch(processedTeams, present) as Rating[][])
  // reorder weights with the same rank permutation so they stay aligned with the
  // teams the model receives in rank-sorted order
  const orderedWeight = normalizedWeight ? unwind(rank, normalizedWeight)[0] : undefined
  // with pairwiseMargin, the models use the scores, as openskill.py does, so
  // reorder them the same way. Without it, the model gets them as in 5.1.0.
  const orderedScore = options.pairwiseMargin && options.score ? { score: unwind(rank, options.score)[0] } : {}
  const newRatings = model(orderedTeams, {
    ...modelOptions,
    ...orderedScore,
    rank: sortBy(identity, rank),
    weight: orderedWeight,
  })
  let reorderedTeams = leaveMatch(teams, unwind(tenet, newRatings)[0], present)

  // margin amplifies rating updates when scores are provided and a team's score differs
  // from opponents by more than the margin threshold. Larger victory margins yield
  // proportionally larger mu changes via log1p, while differences within the margin
  // are treated as ordinary wins/losses. With pairwiseMargin, the model already used it.
  if (options.score && options.margin && !options.pairwiseMargin) {
    const scores = options.score
    const margin = options.margin
    reorderedTeams = reorderedTeams.map((team: Rating[], i: number) => {
      const factor = marginFactor(scores, i, margin)
      return team.map((p: Rating, k: number) => {
        const priorMu = processedTeams[i][k].mu
        return { mu: priorMu + factor * (p.mu - priorMu), sigma: p.sigma }
      })
    })
  }

  // limitSigma prevents sigma from ever going up which can happen when using a tau value.
  // this helps prevent ordinal from ever dropping after winning a game which can feel unfair
  if (TAU && LIMIT_SIGMA) {
    reorderedTeams = reorderedTeams.map((team: Rating[], i: number) =>
      team.map((p, j) => ({
        ...p,
        sigma: Math.min(p.sigma, teams[i][j].sigma),
      }))
    )
  }

  return reorderedTeams as RateResult<T>
}

export default rate

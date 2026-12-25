import { all, any, equals, map, zipWith } from 'ramda'
import { Options, Rating } from './types'

type Players = readonly Readonly<Rating>[]

const isFraction = (value: unknown): boolean => typeof value === 'number' && value >= 0 && value <= 1

const sizes = map((list: readonly unknown[]) => list.length)

const isAbsentTeam = (team: number[]): boolean => team.length > 0 && all(equals(0), team)

/**
 * Throw if `present` cannot be used with these teams. A wrong `present` gives
 * wrong ratings without a sign, so it is better to stop: a caller who passes
 * minutes, and not a fraction, gets an error here.
 */
export const checkPresent = (teams: readonly Players[], { present, balance }: Options): void => {
  if (present === undefined) return
  if (balance) {
    throw new Error('present and balance cannot be used together')
  }
  if (!equals(sizes(present), sizes(teams))) {
    throw new Error('present must have the same shape as teams: one number for each player')
  }
  if (!all(all(isFraction), present)) {
    throw new RangeError('present must have only numbers from 0 to 1')
  }
  if (any(isAbsentTeam, present)) {
    throw new RangeError('present must be more than 0 for at least one player on each team')
  }
}

const scale = ({ mu, sigma }: Readonly<Rating>, a: number): Rating => ({ mu: a * mu, sigma: a * sigma })

/**
 * Scale each player by the part of the match that they played, before a model
 * sees them.
 *
 * Hua & Weng (2026) define the strength of a team as the weighted sum
 * Σ α θ of its players, so its mean is Σ α μ and its variance is Σ α² σ². A
 * model adds the mu and the sigma² of the players that it gets. Thus, when it
 * gets players with α μ and α σ, it finds those sums and needs no change.
 */
export const enterMatch = (teams: readonly Players[], present: number[][] | undefined): readonly Players[] =>
  present === undefined ? teams : zipWith(zipWith(scale), teams, present)

/**
 * Undo `enterMatch` on the ratings that a model returns. For a team with the
 * mean change Ω and the variance change Δ, a player then has the update of
 * Hua & Weng (2026), equations 14a and 16:
 *
 *   mu + (α σ² / σ_team²) Ω
 *   σ² (1 - (α σ / σ_team)² Δ)
 *
 * A player with α = 0 was not in the match, and gets the rating from `before`.
 */
export const leaveMatch = (
  before: readonly Players[],
  after: Rating[][],
  present: number[][] | undefined
): Rating[][] =>
  present === undefined
    ? after
    : after.map((team, i) =>
        team.map(({ mu, sigma }, j) => {
          const a = present[i][j]
          const { mu: beforeMu, sigma: beforeSigma } = before[i][j]
          return a === 0 ? { mu: beforeMu, sigma: beforeSigma } : { mu: mu / a, sigma: sigma / a }
        })
      )

/**
 * The teams that a prediction uses: scaled as in `enterMatch`, and without the
 * players who are not in the match. Thus, a player with α = 0 does not change
 * the prediction, also where it depends on the number of players.
 */
export const presentTeams = (teams: Rating[][], options: Options): Rating[][] => {
  checkPresent(teams, options)
  const { present } = options
  return present === undefined
    ? teams
    : enterMatch(teams, present).map((team, i) => team.filter((_, j) => present[i][j] > 0))
}

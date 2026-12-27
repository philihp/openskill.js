export type Rating = {
  mu: number
  sigma: number
}

export type Team = Rating[]

export type Teams = readonly (readonly Rating[])[]

export type RateTeam<U extends readonly Rating[]> = {
  -readonly [J in keyof U]: Rating
}

export type RateResult<T extends Teams> = {
  -readonly [K in keyof T]: RateTeam<T[K]>
}

export type Rank = number

export type Gamma = (c: number, k: number, mu: number, sigmaSq: number, team: Rating[], qRank: number) => number

/**
 * A read-only type for the teams that a model gets. Declare the parameter with
 * it, as in `(teams: ModelTeams) => ...`, and TypeScript shows an error if your
 * model changes them.
 */
export type ModelTeams = readonly (readonly Readonly<Rating>[])[]

/**
 * A model must not change the teams that it gets. It must return new teams with
 * new ratings. This type does not enforce that, because read-only parameters
 * would refuse a model that declares `teams: Rating[][]`, which is a breaking
 * change. Use `ModelTeams` to enforce it in your model.
 */
export type Model = (teams: Team[], options?: Options) => Team[]

export type Options = {
  z?: number
  mu?: number
  sigma?: number
  epsilon?: number
  gamma?: Gamma
  beta?: number
  model?: Model
  rank?: Rank[]
  score?: number[]
  weight?: number[][]
  weightBounds?: [number, number] | null
  /**
   * The part of the match that each player played, shaped like `teams`. Each
   * value is from 0 (not there) to 1 (the full match). TypeScript has no type
   * for a range of numbers, so `rate` and the predictions check the values, and
   * throw a `RangeError` for a value that is not in the range.
   */
  present?: number[][]
  tau?: number
  margin?: number
  /**
   * How `rate` uses `margin`. When `true`, each model uses the score difference
   * of each pair of teams in the expected result, as openskill.py does. When
   * `false` or not set, `rate` multiplies each change in `mu` by a factor after
   * the model, as in 5.x. The next major version will use `true` as the
   * default.
   */
  pairwiseMargin?: boolean
  alpha?: number
  target?: number
  limitSigma?: boolean
  balance?: boolean
  kappa?: number
  windowSize?: number
  /**
   * For `predictWin`, `predictDraw` and `predictRank`. When `true`, each
   * comparison of two teams uses `2 * beta ** 2`, as openskill.py does. When
   * `false` or not set, `predictWin` and `predictRank` use one `beta ** 2` for
   * each team in the game, and `predictDraw` uses one for each player, as in
   * 5.x. The next major version will use `true` as the default.
   */
  pairwiseBeta?: boolean
}

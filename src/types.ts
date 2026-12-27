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
 * A model must not change the teams that it gets. It must return new teams with
 * new ratings. The types do not enforce this: read-only parameters would refuse
 * a model that declares `teams: Rating[][]`, which is a breaking change.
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
  alpha?: number
  target?: number
  limitSigma?: boolean
  balance?: boolean
  kappa?: number
  windowSize?: number
}

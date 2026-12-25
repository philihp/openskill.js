'use client'
import { useState } from 'react'
import { Chart } from '@/components/chart'
import { Slider } from '@/components/controls'
import { Readout } from '@/components/readout'
import { fixed, signed } from '@/lib/scale'
import { MU, linspace, presentTeamAfter, presentWinChance, type Point } from '@/lib/scenarios'

export function PresentExplorer() {
  const [a, setA] = useState(1)
  const [b, setB] = useState(0.5)
  // rate throws when a team has no player who was there, so A stays above 0
  const curve = (outcome: 'win' | 'loss'): Point[] =>
    linspace(0, 1, 41).map((part) => [part, presentTeamAfter([a, part], outcome)[1].mu - MU])
  const [afterA, afterB] = presentTeamAfter([a, b], 'win')

  return (
    <div className="explorer">
      <div className="controls">
        <Slider
          label="present, for player A"
          value={a}
          min={0.05}
          max={1}
          step={0.05}
          onChange={setA}
          format={(v) => fixed(v, 2)}
        />
        <Slider
          label="present, for player B"
          value={b}
          min={0}
          max={1}
          step={0.05}
          onChange={setB}
          format={(v) => fixed(v, 2)}
        />
      </div>
      <Chart
        title="Rating change of B against the part of the match that B played"
        series={[
          { label: 'win', points: curve('win') },
          { label: 'loss', points: curve('loss') },
        ]}
        xLabel="present, for player B"
        yLabel="change in mu of B"
        marker={{ x: b, label: 'selected part' }}
      />
      <Readout
        items={[
          ['chance to win before the match', fixed(presentWinChance([a, b]), 3)],
          ['change in mu of A after a win', signed(afterA.mu - MU, 3)],
          ['change in mu of B after a win', signed(afterB.mu - MU, 3)],
          ['sigma of A and B after a win', `${fixed(afterA.sigma, 3)} and ${fixed(afterB.sigma, 3)}`],
        ]}
      />
    </div>
  )
}

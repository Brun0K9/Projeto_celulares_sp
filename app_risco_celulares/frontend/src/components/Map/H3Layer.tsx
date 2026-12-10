import { useMemo } from 'react';
import { Polygon, Tooltip } from 'react-leaflet';
import { useApp } from '../../contexts/AppContext';
import { h3CellToBoundary } from '../../services/h3Service';
import { bandFor, scorePercent } from '../../utils/riskColors';

/**
 * Camada de hexágonos H3: exibe apenas as células já consultadas no
 * período ativo, coloridas pela faixa de risco.
 */
export default function H3Layer() {
  const { riskCells, periodo, selected } = useApp();

  const cells = useMemo(
    () => riskCells.filter((c) => c.periodo === periodo),
    [riskCells, periodo],
  );

  return (
    <>
      {cells.map((cell) => {
        const band = bandFor(cell.score);
        const isSelected = selected?.h3Cell === cell.h3Cell;
        return (
          <Polygon
            key={`${cell.h3Cell}|${cell.periodo}`}
            positions={h3CellToBoundary(cell.h3Cell)}
            pathOptions={{
              color: band.edge,
              weight: isSelected ? 3 : 1,
              fillColor: band.color,
              fillOpacity: isSelected ? 0.65 : 0.45,
              dashArray: isSelected ? undefined : '4 2',
            }}
          >
            <Tooltip sticky>
              <span className="text-xs font-semibold">
                Risco {band.label}: {scorePercent(cell.score)}
              </span>
              <br />
              <span className="text-xs opacity-70">
                H3 {cell.h3Cell} · {cell.periodo}
              </span>
            </Tooltip>
          </Polygon>
        );
      })}
    </>
  );
}

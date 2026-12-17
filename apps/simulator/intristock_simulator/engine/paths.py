"""O caminho de cada trade que se grava com ele: a excursão adversa (MAE) e a
favorável (MFE) em % do preço de entrada e as velas (do tempo gráfico) em que
esteve aberto."""

import numpy as np

from ..market.candles import Bars, Candles


def fill_trade_paths(trades, bars: Bars, minutes: Candles) -> None:
    """Preenche `mae_pct`, `mfe_pct` e `bars` de cada trade, pelos minutos entre a entrada e a saída."""
    for trade in trades:
        first = int(np.searchsorted(minutes.time, trade.entry_time, side="left"))
        last = min(int(np.searchsorted(minutes.time, trade.exit_time, side="left")), len(minutes) - 1)
        high = float(minutes.high[first:last + 1].max()) if last >= first else trade.entry_price
        low = float(minutes.low[first:last + 1].min()) if last >= first else trade.entry_price
        entry_bar = int(np.searchsorted(bars.time, trade.entry_time, side="right")) - 1
        exit_bar = int(np.searchsorted(bars.time, trade.exit_time, side="right")) - 1
        price = trade.entry_price
        if trade.side == "long":
            mae, mfe = (low / price - 1) * 100, (high / price - 1) * 100
        else:
            mae, mfe = (1 - high / price) * 100, (1 - low / price) * 100
        trade.mae_pct = min(mae, 0.0)
        trade.mfe_pct = max(mfe, 0.0)
        trade.bars = max(exit_bar - entry_bar, 1)

"""Horários → Sazonalidade: os meses e os trimestres do calendário, e as partes do mês.

O retorno de um mês (na hora de Lisboa) é o P&L dos trades que fecharam nele sobre o capital
no início dele (o inicial, os depósitos e o P&L já fechado); o do ativo vai do primeiro preço
ao último desse mês. Cada mês do calendário (janeiro…) e cada trimestre leva a média ao longo
dos anos da simulação e quantos anos entraram. As partes do mês (dias 1–5, 6–25, 26–31 e a
última sexta, a de expiração) contam os trades fechados pelo dia em que abriram: os trades,
a win rate, a expectancy em R e o P&L. O ecrã só desenha.
"""

import calendar
from datetime import datetime

import numpy as np

from ..engine.capital import _deposits
from ..engine.models import Trade
from ..market.candles import Candles
from .hours_common import ZONE, closed, expectancy_r, local, mean, win_rate

PARTS = (("start", 1, 5), ("middle", 6, 25), ("end", 26, 31))


def _ms(year: int, month: int) -> int:
    return int(datetime(year, month, 1, tzinfo=ZONE).timestamp() * 1000)


def _periods(start_ms: int, end_ms: int, step: int) -> list[tuple[int, int, int, int]]:
    """Os períodos de `step` meses (1 ou 3) do calendário de Lisboa que tocam no intervalo:
    (ano, índice — o mês ou o trimestre, de 1 em diante —, início, fim)."""
    first = local(start_ms)
    index = (first.year * 12 + first.month - 1) // step * step
    periods = []
    while True:
        year, month = divmod(index, 12)
        begin = _ms(year, month + 1)
        if begin >= end_ms:
            break
        after_year, after_month = divmod(index + step, 12)
        finish = _ms(after_year, after_month + 1)
        periods.append((year, month // step + 1, max(begin, start_ms), min(finish, end_ms)))
        index += step
    return periods


def _returns(trades, minutes: Candles, initial: float, deposits, periods) -> list[dict]:
    deposit_times, deposit_amounts = deposits
    exits = np.array([trade.exit_time for trade in trades], np.int64)
    pnls = np.array([trade.pnl for trade in trades], float)
    order = np.argsort(exits, kind="stable")
    exits, pnls = exits[order], pnls[order]
    cumulative = np.concatenate(([0.0], np.cumsum(pnls)))
    paid = np.concatenate(([0.0], np.cumsum(deposit_amounts)))
    rows = []
    for year, index, begin, finish in periods:
        before = cumulative[int(np.searchsorted(exits, begin, side="left"))]
        inside = cumulative[int(np.searchsorted(exits, finish, side="left"))] - before
        capital = initial + paid[int(np.searchsorted(deposit_times, begin, side="left"))] + before
        first = int(np.searchsorted(minutes.time, begin, side="left"))
        last = int(np.searchsorted(minutes.time, finish, side="left")) - 1
        asset = None
        if first <= last and minutes.open[first] > 0:
            asset = (float(minutes.close[last]) / float(minutes.open[first]) - 1) * 100
        rows.append(
            {"year": year, "index": index, "strategy": inside / capital * 100 if capital > 0 else None, "asset": asset}
        )
    return rows


def _calendar(rows: list[dict], size: int) -> list[dict]:
    return [
        {
            "index": index,
            "strategy": mean([row["strategy"] for row in rows if row["index"] == index]),
            "asset": mean([row["asset"] for row in rows if row["index"] == index]),
            "years": len({row["year"] for row in rows if row["index"] == index}),
        }
        for index in range(1, size + 1)
    ]


def _part(name: str, trades: list[Trade]) -> dict:
    return {
        "part": name,
        "n": len(trades),
        "win": win_rate(trades),
        "r": expectancy_r(trades),
        "pnl": sum(trade.pnl for trade in trades) if trades else None,
    }


def _is_expiry(moment: datetime) -> bool:
    """A última sexta do mês."""
    return moment.weekday() == 4 and moment.day + 7 > calendar.monthrange(moment.year, moment.month)[1]


def hour_seasonality_block(
    trades: list[Trade], summary: dict, minutes: Candles, strategy: dict, start_ms: int
) -> dict:
    """O bloco gravado em `SimulationRun.hourSeasonality`."""
    end_ms = int(minutes.time[-1]) + 60_000
    initial = float(summary["initialCapital"])
    times, amounts = _deposits(strategy, start_ms, int(minutes.time[-1]))
    deposits = (np.asarray(times, np.int64), np.asarray(amounts, float))
    months = _returns(trades, minutes, initial, deposits, _periods(start_ms, end_ms, 1))
    quarters = _returns(trades, minutes, initial, deposits, _periods(start_ms, end_ms, 3))
    done = closed(trades)
    days = [(trade, local(trade.entry_time)) for trade in done]
    parts = [_part(name, [trade for trade, day in days if first <= day.day <= last]) for name, first, last in PARTS]
    parts.append(_part("expiry", [trade for trade, day in days if _is_expiry(day)]))
    return {
        "fromYear": local(start_ms).year,
        "toYear": local(end_ms - 1).year,
        "months": _calendar(months, 12),
        "quarters": _calendar(quarters, 4),
        "monthParts": parts,
    }

"""Horários → Por dia da semana: os trades fechados pelo dia (Lisboa) em que abriram.

Cada dia (0 = segunda) tem os trades, a win rate, a % de stops, o P&L, o R médio, a entrada
com mais P&L, o P&L de cada entrada, os stops dos trades abertos nesse dia contra os stops
que caíram nesse dia (pela hora de saída), a duração média em velas e as velas médias até
cada tipo de saída. O ecrã só desenha.
"""

from ..engine.models import Trade
from .hours_common import closed, entries_of, expectancy_r, local, mean_bars, win_rate

DAYS = 7
# As saídas da tabela da duração
DURATION_REASONS = ("stop_loss", "take_profit", "trailing_stop", "time")


def _day(day: int, trades: list[Trade], stops_hit: int) -> dict:
    count = len(trades)
    stops = sum(trade.exit_reason == "stop_loss" for trade in trades)
    by_entry: dict[str, float] = {}
    for trade in trades:
        key = str(trade.entry_rule)
        by_entry[key] = by_entry.get(key, 0.0) + trade.pnl
    best = max(by_entry, key=lambda rule: (by_entry[rule], -int(rule))) if by_entry else None
    return {
        "day": day,
        "n": count,
        "win": win_rate(trades),
        "stopsPct": stops / count * 100 if count else None,
        "pnl": sum(trade.pnl for trade in trades) if count else None,
        "r": expectancy_r(trades),
        "bestEntry": int(best) if best is not None and by_entry[best] > 0 else None,
        "byEntry": by_entry,
        "stopsOpened": stops,
        "stopsHit": stops_hit,
        "bars": mean_bars(trades),
        "barsTo": {
            name: mean_bars([trade for trade in trades if trade.exit_reason == name]) for name in DURATION_REASONS
        },
    }


def hour_weekday_block(trades: list[Trade], strategy: dict) -> dict:
    """O bloco gravado em `SimulationRun.hourWeekday`."""
    done = closed(trades)
    opened: list[list[Trade]] = [[] for _ in range(DAYS)]
    hit = [0] * DAYS
    for trade in done:
        opened[local(trade.entry_time).weekday()].append(trade)
        if trade.exit_reason == "stop_loss":
            hit[local(trade.exit_time).weekday()] += 1
    return {
        "total": len(done),
        "entries": entries_of(done, strategy),
        "durationReasons": list(DURATION_REASONS),
        "days": [_day(day, opened[day], hit[day]) for day in range(DAYS)],
    }

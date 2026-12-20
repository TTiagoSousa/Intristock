"""Horários → Hora de saída: os trades fechados pela hora de Lisboa a que saíram.

Cada hora tem os trades de cada motivo de saída (stop, alvo, trailing, break-even, tempo e
os outros juntos), os stops e as saídas a ganhar (alvo, trailing e break-even com P&L
positivo). Por entrada: os stops, as 3 horas com mais, a hora média de entrada e de saída
(média circular), a hora com mais saídas a ganhar, os stops na 1.ª hora (até 60 min depois
de entrar) e os de madrugada (00h–06h). O ecrã só desenha.
"""

from ..engine.models import Trade
from .hours_common import (
    EARLY_LAST_HOUR,
    HOUR_MS,
    REASONS,
    circular_minutes,
    closed,
    entries_of,
    is_early_stop,
    is_win_exit,
    local,
    reason,
)

HOURS = 24
TOP_HOURS = 3


def _hour_counts(trades: list[Trade]) -> list[int]:
    counts = [0] * HOURS
    for trade in trades:
        counts[local(trade.exit_time).hour] += 1
    return counts


def _top_hours(counts: list[int], size: int) -> list[dict]:
    ranked = sorted((hour for hour in range(HOURS) if counts[hour]), key=lambda hour: (-counts[hour], hour))
    return [{"hour": hour, "n": counts[hour]} for hour in ranked[:size]]


def _entry(rule: int, name: str, trades: list[Trade]) -> dict:
    stops = [trade for trade in trades if trade.exit_reason == "stop_loss"]
    wins = [trade for trade in trades if is_win_exit(trade)]
    first_hour = sum(trade.exit_time - trade.entry_time <= HOUR_MS for trade in stops)
    top_win = _top_hours(_hour_counts(wins), 1)
    return {
        "rule": rule,
        "name": name,
        "n": len(trades),
        "stops": len(stops),
        "topStopHours": _top_hours(_hour_counts(stops), TOP_HOURS),
        "avgEntry": circular_minutes([trade.entry_time for trade in trades]),
        "avgExit": circular_minutes([trade.exit_time for trade in trades]),
        "topWinHour": top_win[0]["hour"] if top_win else None,
        "firstHourStops": first_hour,
        "firstHourPct": first_hour / len(stops) * 100 if stops else None,
        "earlyStops": sum(is_early_stop(trade) for trade in stops),
    }


def hour_exit_block(trades: list[Trade], strategy: dict) -> dict:
    """O bloco gravado em `SimulationRun.hourExit`."""
    done = closed(trades)
    hours = [
        {"hour": hour, "n": 0, "byReason": {name: 0 for name in (*REASONS, "other")}, "stops": 0, "wins": 0}
        for hour in range(HOURS)
    ]
    for trade in done:
        row = hours[local(trade.exit_time).hour]
        row["n"] += 1
        row["byReason"][reason(trade)] += 1
        row["stops"] += trade.exit_reason == "stop_loss"
        row["wins"] += is_win_exit(trade)
    entries = entries_of(done, strategy)
    return {
        "total": len(done),
        "earlyLastHour": EARLY_LAST_HOUR,
        "reasons": [*REASONS, "other"],
        "hours": hours,
        "entries": [
            _entry(entry["rule"], entry["name"], [trade for trade in done if trade.entry_rule == entry["rule"]])
            for entry in entries
        ],
    }

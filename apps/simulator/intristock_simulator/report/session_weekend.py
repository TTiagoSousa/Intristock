"""Sessões e gaps → Fins de semana e gaps (em UTC): a vela das 00h UTC, os trades que
atravessam a vela diária e o fim de semana, e os stops que saíram com gap.

O cripto não fecha, mas a vela diária das 00h UTC faz de abertura: a variação dela é a da
primeira hora de cada dia UTC (do primeiro preço ao último). Um trade atravessa a vela
diária se estava aberto à meia-noite UTC, e o fim de semana se estava aberto ao sábado às
00h ou à segunda às 00h UTC. Um stop com gap saiu pior do que o nível (o último, se o stop
mexeu) mais o slippage da estratégia: o minuto abriu já do outro lado. O custo extra é essa
diferença vezes a quantidade que ainda estava aberta. O fim de semana em janelas UTC: o
«volume vs semana» é o volume médio por minuto da janela face à média de todos os minutos, e
os trades os que entraram nela. O ecrã só desenha.
"""

import numpy as np

from ..engine.models import Trade
from ..market.candles import Candles
from .hours_common import closed, expectancy_r, mean
from .sessions_common import DAY_MS, HOUR_MS, hour_change, hourly, money, stops

RECENT_DAYS = 180
# (nome, dia da semana UTC do início — 0 = segunda —, hora do início, horas de duração)
WINDOWS = (
    ("friday_night", 4, 20, 4),
    ("saturday", 5, 0, 24),
    ("sunday", 6, 0, 24),
    ("sunday_open", 6, 22, 4),
)


def _weekday(ms) -> np.ndarray:
    return (np.asarray(ms, np.int64) // DAY_MS + 3) % 7


def _crosses_day(trade: Trade) -> bool:
    return (trade.exit_time - 1) // DAY_MS > trade.entry_time // DAY_MS


def _crosses_weekend(trade: Trade) -> bool:
    """Aberto num sábado ou numa segunda às 00h UTC."""
    day = trade.entry_time // DAY_MS + 1
    last = (trade.exit_time - 1) // DAY_MS
    while day <= last:
        if (day + 3) % 7 in (0, 5):
            return True
        day += 1
    return False


def _gap_cost(trade: Trade, slippage: float) -> float | None:
    """O que um stop com gap custou a mais do que o nível com slippage (negativo), ou None."""
    if trade.exit_reason != "stop_loss" or trade.stop_level is None:
        return None
    level = trade.stop_moves[-1]["level"] if trade.stop_moves else trade.stop_level
    direction = 1 if trade.side == "long" else -1
    planned = level * (1 - direction * slippage)
    worse = (trade.exit_price - planned) * direction
    if worse >= -abs(planned) * 1e-9:
        return None
    quantity = trade.quantity + sum(add["quantity"] for add in trade.adds or []) - sum(
        part["quantity"] for part in trade.partials or []
    )
    return float(worse * quantity)


def _group(name: str, trades: list[Trade], gaps: set[int]) -> dict:
    return {
        "group": name,
        "n": len(trades),
        "pnl": money(trades),
        "stops": stops(trades),
        "gaps": sum(id(trade) in gaps for trade in trades),
    }


def session_weekend_block(trades: list[Trade], minutes: Candles, strategy: dict, start_ms: int) -> dict:
    """O bloco gravado em `SimulationRun.sessionWeekend`."""
    done = closed(trades)
    candles = hourly(minutes, start_ms)
    change = hour_change(candles)
    midnight = (candles.time % DAY_MS == 0) & np.isfinite(change)
    days, moves = candles.time[midnight], change[midnight]
    weekdays = _weekday(days)
    biggest = int(np.argmax(np.abs(moves))) if len(moves) else None

    slippage = float(strategy.get("slippagePct") or 0) / 100
    costs = {id(trade): cost for trade in done if (cost := _gap_cost(trade, slippage)) is not None}
    crossing = [trade for trade in done if _crosses_day(trade)]
    weekend = [trade for trade in done if _crosses_weekend(trade)]

    first = int(np.searchsorted(minutes.time, start_ms, side="left"))
    times = np.asarray(minutes.time[first:], np.int64)
    volume = np.asarray(minutes.volume[first:], float)
    overall = float(volume.mean()) if len(volume) else 0.0
    week_ms = (times // DAY_MS + 3) % 7 * DAY_MS + times % DAY_MS
    entries = np.array([(trade.entry_time // DAY_MS + 3) % 7 * DAY_MS + trade.entry_time % DAY_MS for trade in done],
                       np.int64)
    windows = []
    for name, day, hour, length in WINDOWS:
        begin = day * DAY_MS + hour * HOUR_MS
        end = begin + length * HOUR_MS
        # Uma janela que passa de domingo para segunda dá a volta à semana
        inside = (week_ms >= begin) & (week_ms < end) | (week_ms < end - 7 * DAY_MS)
        chosen = (entries >= begin) & (entries < end) | (entries < end - 7 * DAY_MS) if len(entries) else []
        own = [trade for trade, flag in zip(done, chosen) if flag]
        windows.append({
            "window": name,
            "volumeVsWeek": (
                (float(volume[inside].mean()) / overall - 1) * 100 if overall > 0 and inside.any() else None
            ),
            "n": len(own),
            "r": expectancy_r(own),
            "pnl": money(own),
        })

    recent = days >= (days[-1] - (RECENT_DAYS - 1) * DAY_MS) if len(days) else np.zeros(0, bool)
    gaps = set(costs)
    return {
        "total": len(done),
        "candles": len(days),
        "mondays": int((weekdays == 0).sum()),
        "meanMove": mean([abs(float(value)) for value in moves]),
        "biggest": {"day": int(days[biggest]), "pct": float(moves[biggest])} if biggest is not None else None,
        "crossDaily": len(crossing),
        "crossDailyPct": len(crossing) / len(done) * 100 if done else None,
        "crossWeekend": len(weekend),
        "gapStops": len(costs),
        "gapCost": float(sum(costs.values())) if costs else None,
        "recent": [{"day": int(day), "pct": float(pct)} for day, pct in zip(days[recent], moves[recent])],
        "byWeekday": [
            {
                "day": day,
                "n": int((weekdays == day).sum()),
                "pct": mean([abs(float(value)) for value in moves[weekdays == day]]),
            }
            for day in range(7)
        ],
        "windows": windows,
        "groups": [
            _group("same_day", [trade for trade in done if not _crosses_day(trade)], gaps),
            _group("cross_daily", crossing, gaps),
            _group("cross_weekend", weekend, gaps),
            _group("long", [trade for trade in done if trade.side == "long"], gaps),
            _group("short", [trade for trade in done if trade.side == "short"], gaps),
            _group("all", done, gaps),
        ],
    }
